import express from 'express';
import { authenticateToken } from './auth.js';

const router = express.Router();

export function createTaskRoutes(pool) {
  router.put('/:id', authenticateToken, async (req, res) => {
    const { id } = req.params;
    const { task_name, is_completed, client_can_complete } = req.body;

    console.log('PUT /api/tasks/:id - Task ID:', id, 'User ID:', req.user.id, 'Data:', req.body);

    try {
      const existing = await pool.query(
        `SELECT t.id FROM tasks t
         JOIN categories c ON t.category_id = c.id
         WHERE t.id = $1 AND t.user_id = $2`,
        [id, req.user.id]
      );

      if (existing.rows.length === 0) {
        console.log('Task not found or not owned by user');
        return res.status(404).json({ error: 'Task not found' });
      }

      const query = `
        UPDATE tasks
        SET task_name = COALESCE($1, task_name),
            is_completed = COALESCE($2, is_completed),
            client_can_complete = COALESCE($3, client_can_complete),
            updated_at = NOW()
        WHERE id = $4
        RETURNING *`;

      console.log('Update query:', query);
      const values = [task_name ?? null, is_completed ?? null, client_can_complete ?? null, id];
      console.log('Values:', values);

      const result = await pool.query(query, values);

      console.log('Updated task:', result.rows[0]);

      // Recalculate and update the project's total_progress
      const projectResult = await pool.query(
        `SELECT p.id FROM projects p
         JOIN categories c ON c.project_id = p.id
         WHERE c.id = (SELECT category_id FROM tasks WHERE id = $1)
         AND p.user_id = $2`,
        [id, req.user.id]
      );

      if (projectResult.rows.length > 0) {
        const projectId = projectResult.rows[0].id;

        // Fetch full project data for progress calculation
        const categoriesResult = await pool.query(
          `SELECT id, contribution_weight FROM categories WHERE project_id = $1`,
          [projectId]
        );

        let totalProgress = 0;
        let totalCategoryWeight = 0;

        for (const cat of categoriesResult.rows) {
          const tasksResult = await pool.query(
            `SELECT weightage, is_completed FROM tasks WHERE category_id = $1`,
            [cat.id]
          );

          if (tasksResult.rows.length === 0) continue;

          const catWeight = Number(cat.contribution_weight) || 1;
          totalCategoryWeight += catWeight;

          const totalTaskWeight = tasksResult.rows.reduce((sum, t) => sum + (Number(t.weightage) || 0), 0);
          const completedTaskWeight = tasksResult.rows
            .filter((t) => t.is_completed)
            .reduce((sum, t) => sum + (Number(t.weightage) || 0), 0);

          if (totalTaskWeight > 0) {
            const catProgress = (completedTaskWeight / totalTaskWeight) * 100;
            totalProgress += (catProgress * catWeight);
          }
        }

        if (totalCategoryWeight > 0) {
          totalProgress = Math.round(totalProgress / totalCategoryWeight);
        } else {
          totalProgress = 0;
        }

        await pool.query(
          'UPDATE projects SET total_progress = $1 WHERE id = $2',
          [totalProgress, projectId]
        );
      }

      res.json(result.rows[0]);
    } catch (error) {
      console.error('PUT /api/tasks/:id failed:', error);
      res.status(500).json({ error: 'Failed to update task' });
    }
  });

  router.get('/:taskId/comments', authenticateToken, async (req, res) => {
    const { taskId } = req.params;

    console.log('GET /api/tasks/:taskId/comments called with taskId:', taskId);

    try {
      const taskCheck = await pool.query(
        `SELECT t.id FROM tasks t
         JOIN categories c ON t.category_id = c.id
         WHERE t.id = $1 AND t.user_id = $2`,
        [taskId, req.user.id]
      );

      console.log('Task check result:', taskCheck.rows);

      if (taskCheck.rows.length === 0) {
        console.log('Task not found for taskId:', taskId);
        return res.status(404).json({ error: 'Task not found' });
      }

      const comments = await pool.query(
        `SELECT tc.id, tc.task_id, tc.sender_id, tc.sender_type, tc.message, tc.attachment_url, tc.file_type, tc.created_at,
                u.name AS sender_name
         FROM task_comments tc
         LEFT JOIN users u ON tc.sender_id = u.id
         WHERE tc.task_id = $1
         ORDER BY tc.created_at ASC`,
        [taskId]
      );

      res.json(comments.rows);
    } catch (error) {
      console.error('GET /api/tasks/:taskId/comments failed:', error);
      res.status(500).json({ error: 'Failed to fetch task comments' });
    }
  });

  router.post('/:taskId/comments', authenticateToken, async (req, res) => {
    const { taskId } = req.params;
    const { sender_id, sender_type, message, attachment_url, file_type } = req.body;

    console.log('POST /api/tasks/:taskId/comments called with taskId:', taskId, 'body:', req.body);

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    try {
      const taskCheck = await pool.query(
        `SELECT t.id FROM tasks t
         JOIN categories c ON t.category_id = c.id
         WHERE t.id = $1 AND t.user_id = $2`,
        [taskId, req.user.id]
      );

      console.log('Task check result:', taskCheck.rows);

      if (taskCheck.rows.length === 0) {
        console.log('Task not found for taskId:', taskId);
        return res.status(404).json({ error: 'Task not found' });
      }

      const insertResult = await pool.query(
        `INSERT INTO task_comments (task_id, sender_id, sender_type, message, attachment_url, file_type)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, task_id, sender_id, sender_type, message, attachment_url, file_type, created_at`,
        [taskId, sender_id || req.user.id, sender_type || 'admin', message, attachment_url || null, file_type || null]
      );

      const commentWithName = await pool.query(
        `SELECT tc.id, tc.task_id, tc.sender_id, tc.sender_type, tc.message, tc.attachment_url, tc.file_type, tc.created_at,
                u.name AS sender_name
         FROM task_comments tc
         LEFT JOIN users u ON tc.sender_id = u.id
         WHERE tc.id = $1`,
        [insertResult.rows[0].id]
      );

      res.status(201).json(commentWithName.rows[0]);
    } catch (error) {
      console.error('POST /api/tasks/:taskId/comments failed:', error);
      res.status(500).json({ error: 'Failed to add task comment' });
    }
  });

  router.patch('/:id/chat-toggle', authenticateToken, async (req, res) => {
    const { id } = req.params;

    console.log('PATCH /api/tasks/:id/chat-toggle called with id:', id);

    try {
      const existing = await pool.query(
        `SELECT t.id, t.is_chat_enabled FROM tasks t
         JOIN categories c ON t.category_id = c.id
         WHERE t.id = $1 AND t.user_id = $2`,
        [id, req.user.id]
      );

      console.log('Task check result:', existing.rows);

      if (existing.rows.length === 0) {
        console.log('Task not found for id:', id);
        return res.status(404).json({ error: 'Task not found' });
      }

      const newStatus = !existing.rows[0].is_chat_enabled;

      const result = await pool.query(
        'UPDATE tasks SET is_chat_enabled = $1 WHERE id = $2 RETURNING id, is_chat_enabled',
        [newStatus, id]
      );

      res.json(result.rows[0]);
    } catch (error) {
      console.error('PATCH /api/tasks/:id/chat-toggle failed:', error);
      res.status(500).json({ error: 'Failed to toggle chat' });
    }
  });

  router.patch('/:id/client-complete-toggle', authenticateToken, async (req, res) => {
    const { id } = req.params;

    console.log('PATCH /api/tasks/:id/client-complete-toggle called with id:', id);

    try {
      const existing = await pool.query(
        `SELECT t.id, t.client_can_complete FROM tasks t
         JOIN categories c ON t.category_id = c.id
         WHERE t.id = $1 AND t.user_id = $2`,
        [id, req.user.id]
      );

      console.log('Task check result:', existing.rows);

      if (existing.rows.length === 0) {
        console.log('Task not found for id:', id);
        return res.status(404).json({ error: 'Task not found' });
      }

      const newStatus = !existing.rows[0].client_can_complete;

      const result = await pool.query(
        'UPDATE tasks SET client_can_complete = $1 WHERE id = $2 RETURNING id, client_can_complete',
        [newStatus, id]
      );

      res.json(result.rows[0]);
    } catch (error) {
      console.error('PATCH /api/tasks/:id/client-complete-toggle failed:', error);
      res.status(500).json({ error: 'Failed to toggle client complete' });
    }
  });

  // Public endpoints (no auth)
  router.post('/:taskId/comments/public', async (req, res) => {
    const { taskId } = req.params;
    const { message, attachmentUrl } = req.body;

    console.log('POST /api/tasks/:taskId/comments/public called with taskId:', taskId);

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    try {
      const taskCheck = await pool.query(
        'SELECT t.id, p.user_id FROM tasks t JOIN categories c ON t.category_id = c.id JOIN projects p ON c.project_id = p.id WHERE t.id = $1',
        [taskId]
      );

      console.log('Task check result:', taskCheck.rows);

      if (taskCheck.rows.length === 0) {
        console.log('Task not found for taskId:', taskId);
        return res.status(404).json({ error: 'Task not found' });
      }

      const userId = taskCheck.rows[0].user_id;

      const fileType = attachmentUrl ? (attachmentUrl.startsWith('data:image') ? 'image' : 'file') : null;
      const inserted = await pool.query(
        `INSERT INTO task_comments (task_id, sender_id, sender_type, message, attachment_url, file_type)
         VALUES ($1, $2, 'client', $3, $4, $5)
         RETURNING id, task_id, sender_id, sender_type, message, attachment_url, file_type, created_at`,
        [taskId, userId, message, attachmentUrl || null, fileType]
      );

      res.status(201).json(inserted.rows[0]);
    } catch (error) {
      console.error('POST /api/tasks/:taskId/comments/public failed:', error);
      res.status(500).json({ error: 'Failed to add task comment' });
    }
  });

  router.patch('/:taskId/complete/public', async (req, res) => {
    const { taskId } = req.params;

    try {
      const taskCheck = await pool.query(
        'SELECT t.id, t.client_can_complete, p.user_id FROM tasks t JOIN categories c ON t.category_id = c.id JOIN projects p ON c.project_id = p.id WHERE t.id = $1',
        [taskId]
      );

      if (taskCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Task not found' });
      }

      if (!taskCheck.rows[0].client_can_complete) {
        return res.status(403).json({ error: 'Client is not allowed to complete this task' });
      }

      const result = await pool.query(
        'UPDATE tasks SET is_completed = true, updated_at = NOW() WHERE id = $1 RETURNING id, is_completed',
        [taskId]
      );

      res.json(result.rows[0]);
    } catch (error) {
      console.error('PATCH /api/tasks/:taskId/complete/public failed:', error);
      res.status(500).json({ error: 'Failed to mark task as complete' });
    }
  });

  return router;
}

export default router;

import express from 'express';
import { hashPassword, comparePassword, authenticateToken } from './auth.js';

const router = express.Router();

async function computeAndSaveUserStats(pool, userId) {
  const statsQuery = await pool.query(
    `SELECT 
       COUNT(DISTINCT p.id) AS total_projects,
       COUNT(DISTINCT t.id) AS total_tasks,
       COUNT(DISTINCT CASE WHEN t.is_completed = true THEN t.id END) AS completed_tasks
     FROM projects p
     LEFT JOIN categories c ON c.project_id = p.id
     LEFT JOIN tasks t ON t.category_id = c.id
     WHERE p.user_id = $1`,
    [userId]
  );

  const { total_projects, total_tasks, completed_tasks } = statsQuery.rows[0];
  const success_score = total_tasks > 0 ? Math.round((completed_tasks / total_tasks) * 100) : 100;

  await pool.query(
    `UPDATE users SET total_projects = $1, success_score = $2 WHERE id = $3`,
    [Number(total_projects), success_score, userId]
  );

  return { totalProjects: Number(total_projects), successScore };
}

export function createUserRoutes(pool) {
  // Handle preflight OPTIONS for endpoints (must be before auth middleware)
  router.options('/profile', (req, res) => {
    res.header('Access-Control-Allow-Origin', 'http://localhost:5173');
    res.header('Access-Control-Allow-Methods', 'PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.sendStatus(200);
  });

  router.options('/stats', (req, res) => {
    res.header('Access-Control-Allow-Origin', 'http://localhost:5173');
    res.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.sendStatus(200);
  });

  // Verify current password
  router.post('/verify-password', authenticateToken, async (req, res) => {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'Password is required' });
    }

    try {
      const result = await pool.query(
        'SELECT password_hash FROM users WHERE id = $1',
        [req.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const passwordHash = result.rows[0].password_hash;
      const isValid = await comparePassword(password, passwordHash);

      res.json({ valid: isValid });
    } catch (error) {
      console.error('POST /api/users/verify-password failed:', error);
      res.status(500).json({ error: 'Failed to verify password' });
    }
  });

  // Get developer stats (auto-calculated)
  router.get('/stats', authenticateToken, async (req, res) => {
    try {
      const stats = await computeAndSaveUserStats(pool, req.user.id);
      res.json(stats);
    } catch (error) {
      console.error('GET /api/users/stats failed:', error);
      res.status(500).json({ error: 'Failed to compute stats' });
    }
  });

  // Update user profile (bio and avatar only — stats are auto-calculated)
  router.patch('/profile', authenticateToken, async (req, res) => {
    const { name, avatarUrl, password, bio, totalProjects, successScore } = req.body;
    
    try {
      let passwordHash = null;
      if (password) {
        if (password.length < 6) {
          return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }
        passwordHash = await hashPassword(password);
      }

      const result = await pool.query(
        `UPDATE users 
         SET name = COALESCE($1, name), 
             avatar_url = COALESCE($2, avatar_url), 
             password_hash = COALESCE($3, password_hash),
             bio = COALESCE($4, bio),
             total_projects = COALESCE($5, total_projects),
             success_score = COALESCE($6, success_score),
             updated_at = NOW() 
         WHERE id = $7 
         RETURNING id, name, email, avatar_url, role, bio, total_projects, success_score, created_at, updated_at`,
        [name ?? null, avatarUrl ?? null, passwordHash, bio ?? null, totalProjects ?? null, successScore ?? null, req.user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const updatedUser = result.rows[0];
      
      res.json({
        message: 'Profile updated successfully',
        user: {
          id: updatedUser.id,
          name: updatedUser.name,
          email: updatedUser.email,
          role: updatedUser.role,
          avatarUrl: updatedUser.avatar_url,
          bio: updatedUser.bio,
          totalProjects: updatedUser.total_projects,
          successScore: updatedUser.success_score,
          createdAt: updatedUser.created_at,
          updatedAt: updatedUser.updated_at
        }
      });
    } catch (error) {
      console.error('PATCH /api/users/profile failed:', error);
      res.status(500).json({ error: 'Failed to update profile' });
    }
  });

  // Mark onboarding as completed
  router.post('/complete-onboarding', authenticateToken, async (req, res) => {
    console.log('POST /api/users/complete-onboarding (router) called by user:', req.user?.id);
    try {
      await pool.query(
        `UPDATE users SET has_seen_onboarding = true WHERE id = $1`,
        [req.user.id]
      );
      res.json({ message: 'Onboarding completed' });
    } catch (error) {
      console.error('PUT /api/users/complete-onboarding failed:', error);
      res.status(500).json({ error: 'Failed to update onboarding status' });
    }
  });

  router.options('/complete-onboarding', (req, res) => {
    res.header('Access-Control-Allow-Origin', 'http://localhost:5173');
    res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.sendStatus(200);
  });

  return router;
}

export default router;

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { Pool } from 'pg';
import { validateRequest, projectCreationSchema, messageSchema, authSchema } from './validation.js';
import { hashPassword, comparePassword, generateToken, authenticateToken } from './auth.js';
import { createUserRoutes } from './users.js';
import { createTaskRoutes } from './taskRoutes.js';
import { generateOtp, sendOtpEmail } from './otpMailer.js';


const app = express();

// CORS must be at the very top of middleware stack
app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:3001'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: ['http://localhost:5173', 'http://127.0.0.1:3001'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true
  },
});

const PORT = Number(process.env.PORT) || 5000;
const poolConfig = {
  host: process.env.PGHOST || 'localhost',
  user: process.env.PGUSER || 'postgres',
  database: process.env.PGDATABASE || 'ghost_portal',
  port: Number(process.env.PGPORT) || 5432,
};

const dbPassword = process.env.DB_PASSWORD;
if (!dbPassword) {
  console.error('Error: DB_PASSWORD is missing from .env');
  console.error('Please ensure your .env file contains: DB_PASSWORD=your_password');
  process.exit(1);
}
poolConfig.password = String(dbPassword);

console.log('DB Connection Attempted...');

const pool = new Pool(poolConfig);

console.log('Database configuration loaded successfully');

// Security middleware
app.use(helmet());

// JSON parser with 10mb limit for Base64 images
app.use(express.json({ limit: '10mb' }));

// Compute and save developer stats from real DB data
async function computeAndSaveUserStats(userId) {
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

  return { totalProjects: Number(total_projects), successScore: success_score };
}

// Quick onboard
app.post('/api/users/complete-onboarding', authenticateToken, async (req, res) => {
  console.log('POST /api/users/complete-onboarding called by user:', req.user?.id);
  try {
    await pool.query('UPDATE users SET has_seen_onboarding = true WHERE id = $1', [req.user.id]);
    res.json({ message: 'Onboarding completed' });
  } catch (error) {
    console.error('POST /api/users/complete-onboarding failed:', error);
    res.status(500).json({ error: 'Failed to update onboarding status' });
  }
});

// Mount user routes (CORS already applied at top)
app.use('/api/users', createUserRoutes(pool));
// Mount task routes
app.use('/api/tasks', createTaskRoutes(pool));

// Global error handling middleware
app.use((error, req, res, next) => {
  if (error.code === '23505') { // Unique violation
    return res.status(409).json({ error: 'Resource already exists' });
  }
  if (error.code === '23503') { // Foreign key violation
    return res.status(400).json({ error: 'Referenced resource does not exist' });
  }
  if (error.code === '23502') { // Not null violation
    return res.status(400).json({ error: 'Required field is missing' });
  }
  console.error('Database error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

function normalizeTaskWeightages(tasks) {
  const total = tasks.reduce((sum, task) => sum + (Number(task.weightage) || 0), 0);
  if (total <= 0) {
    return tasks.map((task) => ({ ...task, weightage: 0 }));
  }

  return tasks.map((task) => ({
    ...task,
    weightage: Number((((Number(task.weightage) || 0) / total) * 100).toFixed(2)),
  }));
}

function calculateProjectProgress(project) {
  if (!project.categories?.length) return 0;

  // Filter out categories with no tasks or zero total weight
  const validCategories = project.categories
    .map((category) => ({
      ...category,
      contributionWeight: Number(category.contributionWeight) || 1,
    }))
    .filter((category) => {
      const tasks = category.tasks || [];
      if (!tasks.length) return false;
      const totalTaskWeight = tasks.reduce((sum, task) => sum + (Number(task.weightage) || 0), 0);
      return totalTaskWeight > 0;
    });

  if (validCategories.length === 0) return 0;

  const totalCategoryWeight = validCategories.reduce(
    (sum, category) => sum + (Number(category.contributionWeight) || 0),
    0
  );
  if (totalCategoryWeight <= 0) return 0;

  let totalProgress = 0;
  for (const category of validCategories) {
    const tasks = category.tasks || [];
    const totalTaskWeight = tasks.reduce((sum, task) => sum + (Number(task.weightage) || 0), 0);
    const completedTaskWeight = tasks
      .filter((task) => Boolean(task.isCompleted))
      .reduce((sum, task) => sum + (Number(task.weightage) || 0), 0);
    const categoryProgress = totalTaskWeight > 0 ? (completedTaskWeight / totalTaskWeight) * 100 : 0;
    const categoryShare = ((Number(category.contributionWeight) || 0) / totalCategoryWeight) * 100;
    totalProgress += (categoryProgress * categoryShare) / 100;
  }

  return Math.round(totalProgress);
}

async function initializeSchema() {
  const client = await pool.connect();
  try {
    await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        avatar_url TEXT,
        role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'client')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // Add updated_at column to tasks table if it doesn't exist
    try {
      await client.query(`
        ALTER TABLE tasks 
        ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      `);
    } catch (error) {
      console.log('Note: updated_at column may already exist in tasks table');
    }

    // Add is_chat_enabled column to tasks table if it doesn't exist
    try {
      await client.query(`
        ALTER TABLE tasks 
        ADD COLUMN IF NOT EXISTS is_chat_enabled BOOLEAN NOT NULL DEFAULT FALSE
      `);
    } catch (error) {
      console.log('Note: is_chat_enabled column may already exist in tasks table');
    }

    // Add client_can_complete column to tasks table if it doesn't exist
    try {
      await client.query(`
        ALTER TABLE tasks 
        ADD COLUMN IF NOT EXISTS client_can_complete BOOLEAN NOT NULL DEFAULT FALSE
      `);
    } catch (error) {
      console.log('Note: client_can_complete column may already exist in tasks table');
    }

    // Add file_type column to task_comments table if it doesn't exist
    try {
      await client.query(`
        ALTER TABLE task_comments 
        ADD COLUMN IF NOT EXISTS file_type TEXT
      `);
    } catch (error) {
      console.log('Note: file_type column may already exist in task_comments table');
    }
    await client.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        secret_id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        client_name TEXT NOT NULL,
        total_budget TEXT NOT NULL DEFAULT 'TBD',
        color TEXT NOT NULL DEFAULT '#C9A84C',
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        total_progress INTEGER NOT NULL DEFAULT 0,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#C9A84C',
        contribution_weight NUMERIC(10,2) NOT NULL DEFAULT 1,
        position INTEGER NOT NULL DEFAULT 0
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS tasks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        task_name TEXT NOT NULL,
        weightage NUMERIC(10,2) NOT NULL DEFAULT 0,
        is_completed BOOLEAN NOT NULL DEFAULT FALSE,
        is_chat_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        position INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        sender TEXT NOT NULL CHECK (sender IN ('admin', 'client')),
        text TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_comments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        sender_type TEXT NOT NULL CHECK (sender_type IN ('admin', 'client')),
        message TEXT NOT NULL,
        attachment_url TEXT,
        file_type TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } finally {
    client.release();
  }
}

async function fetchProjectsNested(userId) {
  const projectsQuery = await pool.query(`
    SELECT id, secret_id, name, client_name, total_budget, color, description, status, total_progress
    FROM projects
    WHERE user_id = $1
    ORDER BY created_at DESC;
  `, [userId]);

  if (projectsQuery.rows.length === 0) return [];

  const categoriesQuery = await pool.query(`
    SELECT id, project_id, name, color, contribution_weight, position
    FROM categories
    WHERE user_id = $1
    ORDER BY project_id, position ASC;
  `, [userId]);

  const tasksQuery = await pool.query(`
    SELECT id, category_id, task_name, weightage, is_completed, is_chat_enabled, client_can_complete, position
    FROM tasks
    WHERE user_id = $1
    ORDER BY category_id, position ASC;
  `, [userId]);

  const tasksByCategory = tasksQuery.rows.reduce((acc, task) => {
    if (!acc[task.category_id]) acc[task.category_id] = [];
    acc[task.category_id].push({
      id: task.id,
      taskName: task.task_name,
      weightage: Number(task.weightage),
      isCompleted: task.is_completed,
      isChatEnabled: task.is_chat_enabled,
      clientCanComplete: task.client_can_complete,
    });
    return acc;
  }, {});

  const categoriesByProject = categoriesQuery.rows.reduce((acc, category) => {
    if (!acc[category.project_id]) acc[category.project_id] = [];
    acc[category.project_id].push({
      id: category.id,
      name: category.name,
      color: category.color,
      contributionWeight: Number(category.contribution_weight),
      tasks: tasksByCategory[category.id] || [],
    });
    return acc;
  }, {});

  return projectsQuery.rows.map((project) => ({
    id: project.id,
    project_secret_id: project.secret_id,
    name: project.name,
    clientName: project.client_name,
    totalBudget: project.total_budget,
    totalProgress: Number(project.total_progress),
    color: project.color,
    description: project.description,
    status: project.status,
    categories: categoriesByProject[project.id] || [],
  }));
}

// Authentication Routes
app.post('/api/auth/register', validateRequest(authSchema), async (req, res) => {
  console.log("Auth Data Received:", req.body);
  try {
    const { name, email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    // Check if email already exists
    const existing = await pool.query('SELECT id, is_verified FROM users WHERE email = $1', [email]);

    if (existing.rows.length > 0) {
      if (existing.rows[0].is_verified === true) {
        return res.status(409).json({ error: 'Email already exists' });
      }

      // Unverified account — resend OTP first; only update DB if email succeeds
      const passwordHash = await hashPassword(password);
      const otp = generateOtp();

      try {
        await sendOtpEmail(email, otp, 'Verify your email address');
      } catch (err) {
        return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
      }

      await pool.query(
        `UPDATE users SET name = $1, password_hash = $2, otp_code = $3, otp_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $4`,
        [name || null, passwordHash, otp, existing.rows[0].id]
      );

      return res.status(200).json({
        message: 'Verification code sent to your email',
        requireOTP: true,
        email,
      });
    }

    const passwordHash = await hashPassword(password);
    const otp = generateOtp();

    // Send email BEFORE inserting — fail early if email fails
    try {
      await sendOtpEmail(email, otp, 'Verify your email address');
    } catch (err) {
      return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
    }

    console.log('Attempting to save user to DB:', { name, email });

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, is_verified, otp_code, otp_expires_at)
       VALUES ($1, $2, $3, false, $4, NOW() + INTERVAL '5 minutes')
       RETURNING id, email`,
      [name || null, email, passwordHash, otp]
    );

    console.log('DB Insert Success');

    res.status(201).json({
      message: 'Verification code sent to your email',
      requireOTP: true,
      email,
    });
  } catch (error) {
    console.error('DB Insert Failed:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Alias for signup (same as register)
app.post('/api/auth/signup', validateRequest(authSchema), async (req, res) => {
  console.log("Auth Data Received:", req.body);
  try {
    const { name, email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    // Check if email already exists
    const existing = await pool.query('SELECT id, is_verified FROM users WHERE email = $1', [email]);

    if (existing.rows.length > 0) {
      if (existing.rows[0].is_verified === true) {
        return res.status(409).json({ error: 'Email already exists' });
      }

      const passwordHash = await hashPassword(password);
      const otp = generateOtp();

      try {
        await sendOtpEmail(email, otp, 'Verify your email address');
      } catch (err) {
        return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
      }

      await pool.query(
        `UPDATE users SET name = $1, password_hash = $2, otp_code = $3, otp_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $4`,
        [name || null, passwordHash, otp, existing.rows[0].id]
      );

      return res.status(200).json({
        message: 'Verification code sent to your email',
        requireOTP: true,
        email,
      });
    }

    const passwordHash = await hashPassword(password);
    const otp = generateOtp();

    try {
      await sendOtpEmail(email, otp, 'Verify your email address');
    } catch (err) {
      return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
    }

    console.log('Attempting to save user to DB:', { name, email });

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, is_verified, otp_code, otp_expires_at)
       VALUES ($1, $2, $3, false, $4, NOW() + INTERVAL '5 minutes')
       RETURNING id, email`,
      [name || null, email, passwordHash, otp]
    );

    console.log('DB Insert Success');

    res.status(201).json({
      message: 'Verification code sent to your email',
      requireOTP: true,
      email,
    });
  } catch (error) {
    console.error('DB Insert Failed:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Verify registration OTP
app.post('/api/auth/verify-registration', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    const result = await pool.query(
      `SELECT id, otp_code, otp_expires_at FROM users WHERE email = $1 AND is_verified = false`,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'No pending registration found for this email' });
    }

    const user = result.rows[0];

    if (user.otp_code !== otp) {
      return res.status(400).json({ error: 'Invalid OTP code' });
    }

    if (new Date(user.otp_expires_at) < new Date()) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    }

    // Mark verified and clear OTP
    await pool.query(
      `UPDATE users SET is_verified = true, otp_code = NULL, otp_expires_at = NULL WHERE id = $1`,
      [user.id]
    );

    const fullUser = await pool.query(
      `SELECT id, name, email, role, avatar_url, bio, total_projects, success_score, has_seen_onboarding, created_at FROM users WHERE id = $1`,
      [user.id]
    );

    const finalUser = fullUser.rows[0];
    const token = generateToken(finalUser);
    const stats = await computeAndSaveUserStats(finalUser.id);

    res.json({
      message: 'Email verified successfully',
      user: {
        id: finalUser.id,
        name: finalUser.name,
        email: finalUser.email,
        role: finalUser.role,
        avatarUrl: finalUser.avatar_url,
        bio: finalUser.bio,
        hasSeenOnboarding: finalUser.has_seen_onboarding,
        totalProjects: stats.totalProjects,
        successScore: stats.successScore,
        createdAt: finalUser.created_at,
      },
      token,
    });
  } catch (error) {
    console.error('Verify registration failed:', error);
    res.status(500).json({ error: 'Verification failed' });
  }
});

app.post('/api/auth/login', validateRequest(authSchema), async (req, res) => {
  console.log("Auth Data Received:", req.body);
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    const isValidPassword = await comparePassword(password, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check if email is verified
    if (!user.is_verified) {
      const otp = generateOtp();

      // Send email BEFORE saving OTP — fail early if email fails
      try {
        await sendOtpEmail(email, otp, 'Complete your registration');
      } catch (err) {
        return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
      }

      await pool.query(
        `UPDATE users SET otp_code = $1, otp_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $2`,
        [otp, user.id]
      );

      return res.json({
        message: 'Please verify your email first. A new code has been sent.',
        requireOTP: true,
        email,
      });
    }

    // Generate login OTP
    const otp = generateOtp();

    // Send email BEFORE saving OTP — fail early if email fails
    try {
      await sendOtpEmail(email, otp, 'Your login verification code');
    } catch (err) {
      return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
    }

    await pool.query(
      `UPDATE users SET otp_code = $1, otp_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $2`,
      [otp, user.id]
    );

    res.json({
      message: 'Verification code sent to your email',
      requireOTP: true,
      email,
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Verify login OTP
app.post('/api/auth/verify-login', async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ error: 'Email and OTP are required' });
    }

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1 AND is_verified = true',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'User not found or not verified' });
    }

    const user = result.rows[0];

    if (user.otp_code !== otp) {
      return res.status(400).json({ error: 'Invalid OTP code' });
    }

    if (new Date(user.otp_expires_at) < new Date()) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new one.' });
    }

    // Clear OTP and generate token
    await pool.query(
      `UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE id = $1`,
      [user.id]
    );

    const token = generateToken(user);
    const stats = await computeAndSaveUserStats(user.id);

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarUrl: user.avatar_url,
        bio: user.bio,
        hasSeenOnboarding: user.has_seen_onboarding,
        totalProjects: stats.totalProjects,
        successScore: stats.successScore,
        createdAt: user.created_at,
      },
      token,
    });
  } catch (error) {
    console.error('Verify login failed:', error);
    res.status(500).json({ error: 'Verification failed' });
  }
});

// Resend OTP
app.post('/api/auth/resend-otp', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const result = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const otp = generateOtp();

    // Send email BEFORE saving OTP — fail early if email fails
    try {
      await sendOtpEmail(email, otp, 'Your new verification code');
    } catch (err) {
      return res.status(500).json({ error: 'Failed to send verification email. Check server logs.' });
    }

    await pool.query(
      `UPDATE users SET otp_code = $1, otp_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $2`,
      [otp, result.rows[0].id]
    );

    res.json({ message: 'New verification code sent to your email' });
  } catch (error) {
    console.error('Resend OTP failed:', error);
    res.status(500).json({ error: 'Failed to resend OTP' });
  }
});
app.get('/api/projects', authenticateToken, async (req, res) => {
  try {
    const projects = await fetchProjectsNested(req.user.id);
    res.json(projects);
  } catch (error) {
    console.error('GET /api/projects failed:', error);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

app.get('/api/projects/:id', authenticateToken, async (req, res) => {
  console.log('Param ID:', req.params.id);
  console.log('User ID from Token:', req.user.id);
  
  try {
    const result = await pool.query(
      'SELECT id, secret_id, name, client_name, total_budget, color, description, status, total_progress FROM projects WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    
    console.log('SQL Result:', result.rows);
    
    if (result.rows.length === 0) {
      console.log('No project found for this ID and User combination');
      return res.status(404).json({ error: 'Project not found' });
    }
    
    const project = result.rows[0];
    
    // Fetch categories for this project
    const categoriesQuery = await pool.query(
      `SELECT id, name, color, contribution_weight, position
       FROM categories
       WHERE project_id = $1 AND user_id = $2
       ORDER BY position ASC`,
      [req.params.id, req.user.id]
    );
    
    console.log('Categories query result:', categoriesQuery.rows);
    console.log('Categories count:', categoriesQuery.rows.length);
    
    // Fetch tasks for all categories
    const tasksQuery = await pool.query(
      `SELECT id, category_id, task_name, weightage, is_completed, is_chat_enabled, client_can_complete, position
       FROM tasks
       WHERE category_id IN (SELECT id FROM categories WHERE project_id = $1 AND user_id = $2)
       ORDER BY category_id, position ASC`,
      [req.params.id, req.user.id]
    );
    
    console.log('Tasks query result:', tasksQuery.rows);
    console.log('Tasks count:', tasksQuery.rows.length);
    
    // Organize tasks by category
    const tasksByCategory = tasksQuery.rows.reduce((acc, task) => {
      if (!acc[task.category_id]) acc[task.category_id] = [];
      acc[task.category_id].push({
        id: task.id,
        taskName: task.task_name,
        weightage: Number(task.weightage),
        isCompleted: task.is_completed,
        isChatEnabled: task.is_chat_enabled,
        clientCanComplete: task.client_can_complete,
      });
      return acc;
    }, {});
    
    console.log('Tasks by category:', tasksByCategory);
    
    // Build categories with tasks
    const categories = categoriesQuery.rows.map((category) => ({
      id: category.id,
      name: category.name,
      color: category.color,
      contributionWeight: Number(category.contribution_weight),
      tasks: tasksByCategory[category.id] || [],
    }));
    
    console.log('Final categories array:', categories);
    
    const response = {
      id: project.id,
      project_secret_id: project.secret_id,
      name: project.name,
      clientName: project.client_name,
      totalBudget: project.total_budget,
      totalProgress: Number(project.total_progress),
      color: project.color,
      description: project.description,
      status: project.status,
      categories,
    };
    
    console.log('Final response:', response);
    res.json(response);
  } catch (error) {
    console.error('GET /api/projects/:id failed:', error);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

app.post('/api/projects', authenticateToken, validateRequest(projectCreationSchema), async (req, res) => {
  console.log("Request received at /api/projects:", req.body);
  const data = req.body ?? {};
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const createdProject = await client.query(
      `INSERT INTO projects (name, client_name, total_budget, color, description, status, user_id)
       VALUES ($1, $2, $3, $4, $5, 'active', $6)
       RETURNING id, secret_id, name, client_name, total_budget, color, description, status, total_progress`,
      [
        data.name || 'Untitled Project',
        data.clientName || 'Unknown Client',
        data.totalBudget || 'TBD',
        data.color || '#C9A84C',
        data.description || '',
        req.user.id,
      ]
    );

    const project = createdProject.rows[0];

    for (let categoryIndex = 0; categoryIndex < categories.length; categoryIndex += 1) {
      const category = categories[categoryIndex];
      const createdCategory = await client.query(
        `INSERT INTO categories (project_id, user_id, name, color, contribution_weight, position)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          project.id,
          req.user.id,
          category.name || `Category ${categoryIndex + 1}`,
          category.color || data.color || '#C9A84C',
          Number(category.contributionWeight) || 1,
          categoryIndex,
        ]
      );

      const categoryId = createdCategory.rows[0].id;
      const tasks = normalizeTaskWeightages(
        (Array.isArray(category.tasks) ? category.tasks : []).map((task) => ({
          taskName: task.taskName || '',
          weightage: Number(task.weightage) || 0,
          isCompleted: Boolean(task.isCompleted),
        }))
      );

      for (let taskIndex = 0; taskIndex < tasks.length; taskIndex += 1) {
        const task = tasks[taskIndex];
        await client.query(
          `INSERT INTO tasks (category_id, user_id, task_name, weightage, is_completed, position)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [categoryId, req.user.id, task.taskName || `Task ${taskIndex + 1}`, task.weightage, task.isCompleted, taskIndex]
        );
      }
    }

    const createdPayload = {
      id: project.id,
      project_secret_id: project.secret_id,
      name: project.name,
      clientName: project.client_name,
      totalBudget: project.total_budget,
      color: project.color,
      description: project.description,
      status: project.status,
      categories: categories.map((category) => ({
        ...category,
        tasks: normalizeTaskWeightages(category.tasks || []),
      })),
      totalProgress: 0,
    };

    const totalProgress = calculateProjectProgress(createdPayload);
    await client.query('UPDATE projects SET total_progress = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3', [
      totalProgress,
      project.id,
      req.user.id,
    ]);
    createdPayload.totalProgress = totalProgress;

    await client.query('COMMIT');
    res.status(201).json(createdPayload);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('POST /api/projects failed:', error);
    res.status(500).json({ error: 'Failed to create project' });
  } finally {
    client.release();
  }
});

app.put('/api/projects/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const data = req.body ?? {};
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await client.query('SELECT id FROM projects WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const status = data.status || 'active';
    await client.query(
      `UPDATE projects
       SET name = COALESCE($1, name),
           client_name = COALESCE($2, client_name),
           total_budget = COALESCE($3, total_budget),
           color = COALESCE($4, color),
           description = COALESCE($5, description),
           status = $6,
           updated_at = NOW()
       WHERE id = $7 AND user_id = $8`,
      [data.name, data.clientName, data.totalBudget, data.color, data.description, status, id, req.user.id]
    );

    if (Array.isArray(data.categories)) {
      const incomingCategoryIds = data.categories
        .map((c) => c.id)
        .filter((cid) => cid && typeof cid === 'string' && !cid.startsWith('category-'));

      // Delete categories that are NO LONGER in the payload
      const existingCategories = await client.query(
        'SELECT id FROM categories WHERE project_id = $1 AND user_id = $2',
        [id, req.user.id]
      );
      const existingCategoryIds = existingCategories.rows.map((r) => r.id);
      const categoriesToDelete = existingCategoryIds.filter(
        (existingId) => !incomingCategoryIds.includes(existingId)
      );

      if (categoriesToDelete.length > 0) {
        await client.query(
          'DELETE FROM categories WHERE project_id = $1 AND user_id = $2 AND id = ANY($3::uuid[])',
          [id, req.user.id, categoriesToDelete]
        );
      }

      for (let categoryIndex = 0; categoryIndex < data.categories.length; categoryIndex += 1) {
        const category = data.categories[categoryIndex];
        const categoryId = category.id && typeof category.id === 'string' && !category.id.startsWith('category-')
          ? category.id
          : null;

        let finalCategoryId;
        if (categoryId) {
          const updated = await client.query(
            `UPDATE categories
             SET name = $1, color = $2, contribution_weight = $3, position = $4
             WHERE id = $5 AND project_id = $6 AND user_id = $7
             RETURNING id`,
            [category.name, category.color, Number(category.contributionWeight) || 1, categoryIndex, categoryId, id, req.user.id]
          );
          if (updated.rows.length > 0) {
            finalCategoryId = updated.rows[0].id;
          } else {
            const inserted = await client.query(
              `INSERT INTO categories (project_id, user_id, name, color, contribution_weight, position)
               VALUES ($1, $2, $3, $4, $5, $6)
               RETURNING id`,
              [id, req.user.id, category.name, category.color, Number(category.contributionWeight) || 1, categoryIndex]
            );
            finalCategoryId = inserted.rows[0].id;
          }
        } else {
          const inserted = await client.query(
            `INSERT INTO categories (project_id, user_id, name, color, contribution_weight, position)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id`,
            [id, req.user.id, category.name, category.color, Number(category.contributionWeight) || 1, categoryIndex]
          );
          finalCategoryId = inserted.rows[0].id;
        }

        const tasks = normalizeTaskWeightages(category.tasks || []);
        const incomingTaskIds = tasks
          .map((t) => t.id)
          .filter((tid) => tid && typeof tid === 'string' && !tid.startsWith('task-'));

        // Delete tasks that are NO LONGER in the payload
        const existingTasks = await client.query(
          'SELECT id FROM tasks WHERE category_id = $1',
          [finalCategoryId]
        );
        const existingTaskIds = existingTasks.rows.map((r) => r.id);
        const tasksToDelete = existingTaskIds.filter(
          (existingId) => !incomingTaskIds.includes(existingId)
        );

        if (tasksToDelete.length > 0) {
          await client.query(
            'DELETE FROM tasks WHERE category_id = $1 AND id = ANY($2::uuid[])',
            [finalCategoryId, tasksToDelete]
          );
        }

        for (let taskIndex = 0; taskIndex < tasks.length; taskIndex += 1) {
          const task = tasks[taskIndex];
          const taskId = task.id && typeof task.id === 'string' && !task.id.startsWith('task-')
            ? task.id
            : null;

          if (taskId) {
            await client.query(
              `UPDATE tasks
               SET task_name = $1, weightage = $2, is_completed = $3, position = $4
               WHERE id = $5 AND category_id = $6 AND user_id = $7`,
              [task.taskName, Number(task.weightage) || 0, Boolean(task.isCompleted), taskIndex, taskId, finalCategoryId, req.user.id]
            );
          } else {
            await client.query(
              `INSERT INTO tasks (category_id, user_id, task_name, weightage, is_completed, position)
               VALUES ($1, $2, $3, $4, $5, $6)`,
              [finalCategoryId, req.user.id, task.taskName, Number(task.weightage) || 0, Boolean(task.isCompleted), taskIndex]
            );
          }
        }
      }
    }

    const projects = await fetchProjectsNested(req.user.id);
    const updated = projects.find((project) => project.id === id);
    if (updated) {
      const totalProgress = calculateProjectProgress(updated);
      await client.query('UPDATE projects SET total_progress = $1 WHERE id = $2 AND user_id = $3', [totalProgress, id, req.user.id]);
      updated.totalProgress = totalProgress;
    }

    await client.query('COMMIT');
    res.json(updated || { id, status });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('PUT /api/projects/:id failed:', error);
    res.status(500).json({ error: 'Failed to update project' });
  } finally {
    client.release();
  }
});

app.delete('/api/projects/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  try {
    const deleted = await pool.query('DELETE FROM projects WHERE id = $1 AND user_id = $2 RETURNING id', [id, req.user.id]);
    if (!deleted.rows.length) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ success: true, id });
  } catch (error) {
    console.error('DELETE /api/projects/:id failed:', error);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

app.post('/api/messages', authenticateToken, validateRequest(messageSchema), async (req, res) => {
  const { projectId, sender, text } = req.body;

  try {
    // Validate project ownership
    const projectCheck = await pool.query(
      'SELECT id FROM projects WHERE id = $1 AND user_id = $2',
      [projectId, req.user.id]
    );

    if (!projectCheck.rows.length) {
      return res.status(403).json({ error: 'Forbidden: Project does not belong to you' });
    }

    const inserted = await pool.query(
      `INSERT INTO messages (project_id, user_id, sender, text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, project_id, sender, text, created_at`,
      [projectId, req.user.id, sender, text]
    );

    const savedMessage = inserted.rows[0];
    const payload = {
      id: savedMessage.id,
      projectId: savedMessage.project_id,
      sender: savedMessage.sender,
      text: savedMessage.text,
      timestamp: savedMessage.created_at,
    };

    io.to(`project:${projectId}`).emit('message:new', payload);
    res.status(201).json(payload);
  } catch (error) {
    console.error('POST /api/messages failed:', error);
    res.status(500).json({ error: 'Failed to save message' });
  }
});

app.get('/api/messages/:projectId', authenticateToken, async (req, res) => {
  const { projectId } = req.params;
  try {
    // Validate project ownership
    const projectCheck = await pool.query(
      'SELECT id FROM projects WHERE id = $1 AND user_id = $2',
      [projectId, req.user.id]
    );

    if (!projectCheck.rows.length) {
      return res.status(403).json({ error: 'Forbidden: Project does not belong to you' });
    }

    const messages = await pool.query(
      `SELECT id, project_id, sender, text, created_at
       FROM messages
       WHERE project_id = $1
       ORDER BY created_at ASC`,
      [projectId]
    );

    res.json(
      messages.rows.map((message) => ({
        id: message.id,
        projectId: message.project_id,
        sender: message.sender,
        text: message.text,
        timestamp: message.created_at,
      }))
    );
  } catch (error) {
    console.error('GET /api/messages/:projectId failed:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Public endpoint for client messages - no auth required, uses secret_id
app.post('/api/messages/public', async (req, res) => {
  console.log('POST /api/messages/public called with body:', req.body);
  const { secret_id, content } = req.body;

  if (!secret_id) {
    console.log('Error: Secret ID is missing');
    return res.status(400).json({ error: 'Secret ID is required' });
  }

  if (!content) {
    console.log('Error: Content is missing');
    return res.status(400).json({ error: 'Content is required' });
  }

  try {
    console.log('Looking up project with secret_id:', secret_id);
    // Find project by secret_id
    const projectQuery = await pool.query(
      'SELECT id, user_id FROM projects WHERE secret_id = $1 AND status = $2',
      [secret_id, 'active']
    );

    if (projectQuery.rows.length === 0) {
      console.log('Error: Project not found for secret_id:', secret_id);
      return res.status(400).json({ error: 'Invalid or missing secret_id' });
    }

    const project = projectQuery.rows[0];
    const projectId = project.id;
    const userId = project.user_id;

    console.log('Project found:', { projectId, userId });

    // Insert message with sender_type = 'client'
    const inserted = await pool.query(
      `INSERT INTO messages (project_id, user_id, sender, text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, project_id, sender, text, created_at`,
      [projectId, userId, 'client', content]
    );

    const savedMessage = inserted.rows[0];
    const payload = {
      id: savedMessage.id,
      projectId: savedMessage.project_id,
      sender: savedMessage.sender,
      text: savedMessage.text,
      timestamp: savedMessage.created_at,
    };

    console.log('Message saved successfully:', payload);

    // Emit socket event for real-time updates
    io.to(`project:${projectId}`).emit('message:new', payload);
    res.status(201).json(payload);
  } catch (error) {
    console.error('POST /api/messages/public failed:', error);
    res.status(500).json({ error: 'Failed to save message' });
  }
});

// Public endpoint for client portal - accessible without auth but requires secret_id
app.get('/api/track/:secretId', async (req, res) => {
  const { secretId } = req.params;
  
  if (!secretId) {
    return res.status(400).json({ error: 'Secret ID is required' });
  }

  try {
    const projectQuery = await pool.query(
      `SELECT p.id, p.secret_id, p.name, p.client_name, p.total_budget, p.color, p.description, p.status, p.total_progress, p.user_id,
              u.name as dev_name, u.bio as dev_bio, u.avatar_url as dev_avatar, u.total_projects as dev_total_projects, u.success_score as dev_success_score
       FROM projects p
       LEFT JOIN users u ON p.user_id = u.id
       WHERE p.secret_id = $1 AND p.status = 'active'`,
      [secretId]
    );

    if (projectQuery.rows.length === 0) {
      return res.status(404).json({ error: 'Project not found or inactive' });
    }

    const project = projectQuery.rows[0];

    // Get categories for this project
    const categoriesQuery = await pool.query(
      `SELECT id, name, color, contribution_weight, position
       FROM categories
       WHERE project_id = $1
       ORDER BY position ASC`,
      [project.id]
    );

    // Get tasks for all categories
    const tasksQuery = await pool.query(
      `SELECT id, category_id, task_name, weightage, is_completed, is_chat_enabled, client_can_complete, position
       FROM tasks
       WHERE category_id IN (SELECT id FROM categories WHERE project_id = $1)
       ORDER BY category_id, position ASC`,
      [project.id]
    );

    // Organize tasks by category
    const tasksByCategory = tasksQuery.rows.reduce((acc, task) => {
      if (!acc[task.category_id]) acc[task.category_id] = [];
      acc[task.category_id].push({
        id: task.id,
        taskName: task.task_name,
        weightage: Number(task.weightage),
        isCompleted: task.is_completed,
        isChatEnabled: task.is_chat_enabled,
        clientCanComplete: task.client_can_complete,
      });
      return acc;
    }, {});

    // Build categories with tasks
    const categories = categoriesQuery.rows.map((category) => ({
      id: category.id,
      name: category.name,
      color: category.color,
      contributionWeight: Number(category.contribution_weight),
      tasks: tasksByCategory[category.id] || [],
    }));

    // Get messages for this project
    const messagesQuery = await pool.query(
      `SELECT id, project_id, sender, text, created_at
       FROM messages
       WHERE project_id = $1
       ORDER BY created_at ASC`,
      [project.id]
    );

    const messages = messagesQuery.rows.map((message) => ({
      id: message.id,
      projectId: message.project_id,
      sender: message.sender,
      text: message.text,
      timestamp: message.created_at,
    }));

    res.json({
      id: project.id,
      project_secret_id: project.secret_id,
      name: project.name,
      clientName: project.client_name,
      totalBudget: project.total_budget,
      totalProgress: Number(project.total_progress),
      color: project.color,
      description: project.description,
      status: project.status,
      categories,
      messages,
      developer: {
        name: project.dev_name || 'Developer',
        bio: project.dev_bio || null,
        avatarUrl: project.dev_avatar || null,
        totalProjects: Number(project.dev_total_projects) || 0,
        successScore: Number(project.dev_success_score) || 100,
      }
    });
  } catch (error) {
    console.error('GET /api/track/:secretId failed:', error);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

io.on('connection', (socket) => {
  socket.on('project:join', (projectId) => {
    if (!projectId) return;
    socket.join(`project:${projectId}`);
  });

  socket.on('project:leave', (projectId) => {
    if (!projectId) return;
    socket.leave(`project:${projectId}`);
  });
});

initializeSchema()
  .then(() => {
    httpServer.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize database schema:', error);
    process.exit(1);
  });

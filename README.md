# Meridian — Project Management & Client Tracking Portal

A full-stack project management dashboard for freelance developers and agencies. Manage client projects with categorized task tracking, weighted progress calculation, real-time chat, and a shareable client tracking portal.

## Tech Stack

| Layer     | Technology                                                |
|-----------|-----------------------------------------------------------|
| Frontend  | React 19, TypeScript 6, Vite 8, Tailwind CSS 4           |
| Backend   | Express 5 (Node.js), Socket.IO 4, Nodemailer 8           |
| Database  | PostgreSQL (via `pg`)                                     |
| Auth      | JWT + bcryptjs + Email OTP (6-digit via Gmail SMTP)      |
| Validation| Zod 4                                                     |
| Icons     | lucide-react                                              |
| Animations| framer-motion, canvas-confetti                            |

## Features

### Authentication
- Email/password registration with OTP verification
- Login with emailed OTP (2-factor via Gmail)
- JWT sessions stored in localStorage
- Profile update (name, avatar, bio, password)

### Project Management
- Create projects with nested categories and tasks
- Each task has a weightage; each category has a contribution weight
- Progress is calculated dynamically from task completion × weightage
- Inline editing of categories and tasks on the project detail page
- Soft delete with Trash/Recycle Bin (restore or permanent delete)

### Client / Ghost Tracking Portal
- Each project gets a unique `secret_id` UUID
- Share read-only tracking links: `/track/:secretId`
- Clients see real-time progress with circular/linear bars
- Clients can comment on individual tasks (with file attachments)
- Clients can mark tasks complete if the admin enables `client_can_complete`
- Floating chat bubble for client ↔ developer messaging
- Confetti celebration at 100% completion

### Real-time Chat
- Project-level floating chat (admin ↔ client)
- Task-level threaded discussions with file uploads
- Socket.IO for instant message delivery
- Notification indicators for unseen messages/comments

### Dashboard
- Stats row: active projects, avg completion, completed/in-progress counts
- Project cards with color-coded progress bars
- Profile dropdown with settings and logout
- Notification polling for new messages

## Directory Structure

```
project/
├── index.html                 # Vite entry (title: "Meridian")
├── vite.config.ts             # Vite config (port 3001)
├── package.json               # All dependencies (monorepo-style)
├── .env                       # Root env (Supabase keys, DB password, JWT)
│
├── server/
│   ├── .env                   # Backend env (DB, email, JWT)
│   ├── index.js               # Express + Socket.IO + all API routes
│   ├── auth.js                # JWT middleware, bcrypt helpers
│   ├── users.js               # User profile routes
│   ├── taskRoutes.js          # Task CRUD, comments, public endpoints
│   ├── otpMailer.js           # Nodemailer OTP sender
│   └── validation.js          # Zod schemas
│
├── src/
│   ├── main.tsx               # Frontend entry
│   ├── App.tsx                # Router + route definitions
│   ├── index.css              # Tailwind + custom gold/dark theme
│   ├── types/index.ts         # TypeScript interfaces
│   ├── lib/
│   │   ├── api.ts             # Axios REST client
│   │   ├── auth.ts            # Auth helpers (login, register, tokens)
│   │   ├── socket.ts          # Socket.IO client
│   │   └── projectUtils.ts    # Progress calculation, weight normalization
│   ├── components/
│   │   ├── ProtectedRoute.tsx
│   │   ├── ProjectCard.tsx
│   │   ├── ProjectCreationModal.tsx
│   │   ├── ProfileUpdateModal.tsx
│   │   ├── FloatingChat.tsx
│   │   ├── TaskChatDrawer.tsx
│   │   ├── OtpVerification.tsx
│   │   ├── CircularProgress.tsx
│   │   ├── LinearProgress.tsx
│   │   ├── ErrorBoundary.tsx
│   │   ├── MagneticButton.tsx
│   │   └── ScrollReveal.tsx
│   └── views/
│       ├── Dashboard.tsx
│       ├── LoginPage.tsx
│       ├── ProjectDetailPage.tsx
│       ├── ClientTrackPage.tsx
│       └── TrashPage.tsx
│
└── dist/                      # Production build output
```

## Setup

### Prerequisites
- Node.js 18+
- PostgreSQL running on port 5432
- Gmail account with [App Password](https://myaccount.google.com/apppasswords) (requires 2-Step Verification)

### Installation

```bash
# Install dependencies
npm install

# Configure environment
# Edit server/.env with your DB and email credentials
# Edit .env (root) with Supabase keys (needed for build)
```

### `server/.env`

```env
PORT=5000
PGUSER=postgres
DB_PASSWORD=your_db_password
PGHOST=localhost
PGPORT=5432
PGDATABASE=ghost_portal
JWT_SECRET=your_jwt_secret
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-16-char-app-password
```

### Run

```bash
# Run both server and frontend concurrently
npm run dev:full

# Or run them separately:
npm run server     # Backend on http://127.0.0.1:5000
npm run dev        # Frontend on http://127.0.0.1:3001
```

### Build for production

```bash
npm run build
```

### Available Scripts

| Script      | Description                         |
|-------------|-------------------------------------|
| `dev`       | Vite dev server (frontend only)     |
| `server`    | Nodemon (backend only)              |
| `dev:full`  | Both server and frontend            |
| `build`     | TypeScript check + Vite build       |
| `lint`      | ESLint                              |
| `preview`   | Vite preview of built output        |

## Database

The schema auto-initializes on first server start. Key tables:

| Table            | Purpose                            |
|------------------|------------------------------------|
| `users`          | Admins and client accounts         |
| `projects`       | Projects with status/secret_id     |
| `categories`     | Task groups within a project       |
| `tasks`          | Individual tasks with weightage    |
| `messages`       | Project-level chat messages        |
| `task_comments`  | Task-threaded discussions          |

## API Endpoints

### Auth (no token required)
- `POST /api/auth/register` — Register + send OTP
- `POST /api/auth/signup` — Alias for register
- `POST /api/auth/login` — Login + send OTP
- `POST /api/auth/verify-registration` — Verify registration OTP
- `POST /api/auth/verify-login` — Verify login OTP
- `POST /api/auth/resend-otp` — Resend OTP email

### Projects (token required)
- `GET /api/projects` — List all projects (nested)
- `GET /api/projects/:id` — Single project with categories/tasks
- `POST /api/projects` — Create project
- `PUT /api/projects/:id` — Update project
- `DELETE /api/projects/:id` — Delete (soft)

### Client Tracking (no token required)
- `GET /api/track/:secretId` — Fetch project for client portal
- `POST /api/messages/public` — Client sends chat message
- `POST /api/tasks/:taskId/comments/public` — Client adds task comment
- `PATCH /api/tasks/:taskId/complete/public` — Client toggles task

### Users (token required)
- `GET /api/users/stats` — Get user statistics
- `PATCH /api/users/profile` — Update profile/avatar/password
- `POST /api/users/verify-password` — Verify current password

## Theme

- Dark background (`#050505`), card surface (`#0F0F0F`)
- Gold accent (`#C9A84C`) for highlights and progress
- Font: Inter (extra-light 200/300 weight)
- Matte black & gold OTP email templates

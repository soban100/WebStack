export type Task = {
  id?: string;
  taskName: string;
  weightage: number;
  isCompleted: boolean;
  isChatEnabled?: boolean;
  clientCanComplete?: boolean;
};

export type Category = {
  id?: string;
  name: string;
  color: string;
  contributionWeight?: number;
  tasks: Task[];
};

export type Developer = {
  name: string;
  bio: string | null;
  avatarUrl: string | null;
  totalProjects: number;
  successScore: number;
};

export type Project = {
  id: string;
  project_secret_id?: string;
  name: string;
  clientName: string;
  totalBudget: string;
  totalProgress: number;
  color: string;
  description: string;
  categories: Category[];
  status?: 'active' | 'deleted';
  messages?: ChatMessage[];
  developer?: Developer;
};

export type ChatMessage = {
  id: string;
  sender: 'admin' | 'client';
  text: string;
  timestamp: string;
};

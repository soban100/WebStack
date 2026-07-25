import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Project = {
  id: string;
  title: string;
  description: string;
  category: string;
  color: string;
  created_at: string;
  updated_at: string;
  user_id: string;
};

export type Task = {
  id: string;
  project_id: string;
  title: string;
  description: string;
  weight: number;
  completed: boolean;
  due_date: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  user_id: string;
};

export type ProjectWithStats = Project & {
  tasks: Task[];
  completionPercentage: number;
  totalWeight: number;
  completedWeight: number;
};

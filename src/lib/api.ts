import axios from 'axios';
import type { ChatMessage, Project } from '../types';
import { getToken, getUser } from './auth';

const api = axios.create({
  baseURL: 'http://127.0.0.1:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Public API instance without auth interceptor for Ghost Portal
const publicApi = axios.create({
  baseURL: 'http://127.0.0.1:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add request interceptor to include auth token
api.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add response interceptor to handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 || error.response?.status === 403) {
      // Token expired or invalid - clear auth and redirect to login
      localStorage.removeItem('authToken');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export async function fetchProjects(): Promise<Project[]> {
  const { data } = await api.get<Project[]>('/projects');
  return data;
}

export async function fetchProjectById(projectId: string): Promise<Project> {
  console.log('fetchProjectById called with projectId:', projectId, 'type:', typeof projectId);
  const token = getToken();
  console.log('Token present:', !!token, 'Token length:', token?.length);
  const url = `/projects/${projectId}`;
  console.log('Full URL will be:', `http://127.0.0.1:5000/api${url}`);
  const { data } = await api.get<Project>(url);
  console.log('fetchProjectById response:', data);
  return data;
}

export async function createProject(project: Omit<Project, 'id' | 'totalProgress'>): Promise<Project> {
  const { data } = await api.post<Project>('/projects', project);
  return data;
}

export async function updateProject(projectId: string, payload: Partial<Project>): Promise<Project> {
  const { data } = await api.put<Project>(`/projects/${projectId}`, payload);
  return data;
}

export async function deleteProject(projectId: string): Promise<void> {
  await api.delete(`/projects/${projectId}`);
}

export async function fetchMessages(projectId: string): Promise<ChatMessage[]> {
  const { data } = await api.get<Array<ChatMessage & { projectId: string }>>(`/messages/${projectId}`);
  return data.map((message) => ({
    id: message.id,
    sender: message.sender,
    text: message.text,
    timestamp: message.timestamp,
  }));
}

export async function sendMessage(projectId: string, sender: 'admin' | 'client', text: string): Promise<ChatMessage> {
  const { data } = await api.post<ChatMessage & { projectId: string }>('/messages', {
    projectId,
    sender,
    text,
  });
  return {
    id: data.id,
    sender: data.sender,
    text: data.text,
    timestamp: data.timestamp,
  };
}

// Public endpoint for client messages - no auth required, uses secret_id
export async function sendMessagePublic(secret_id: string, content: string): Promise<ChatMessage> {
  console.log('sendMessagePublic called with:', { secret_id, content });
  try {
    const { data } = await publicApi.post<ChatMessage & { projectId: string }>('/messages/public', {
      secret_id,
      content,
    });
    console.log('sendMessagePublic response:', data);
    return {
      id: data.id,
      sender: data.sender,
      text: data.text,
      timestamp: data.timestamp,
    };
  } catch (error) {
    console.error('sendMessagePublic error:', error);
    throw error;
  }
}

export async function fetchProjectBySecretId(secretId: string): Promise<Project> {
  const { data } = await publicApi.get<Project>(`/track/${secretId}`);
  return data;
}

export async function updateTask(taskId: string, updates: { taskName?: string; weightage?: number; isCompleted?: boolean }): Promise<any> {
  const { data } = await api.put(`/tasks/${taskId}`, {
    task_name: updates.taskName,
    weightage: updates.weightage,
    is_completed: updates.isCompleted,
  });
  return data;
}

export async function fetchTaskComments(taskId: string): Promise<any[]> {
  const { data } = await api.get(`/tasks/${taskId}/comments`);
  return data;
}

export async function addTaskComment(taskId: string, message: string, attachmentUrl?: string, senderType?: 'admin' | 'client'): Promise<any> {
  const user = getUser();
  const file_type = attachmentUrl
    ? (attachmentUrl.startsWith('data:image') ? 'image' : 'file')
    : null;
  const { data } = await api.post(`/tasks/${taskId}/comments`, {
    message,
    attachment_url: attachmentUrl,
    sender_type: senderType,
    sender_id: user?.id,
    file_type,
  });
  return data;
}

export async function toggleTaskChat(taskId: string): Promise<any> {
  const { data } = await api.patch(`/tasks/${taskId}/chat-toggle`);
  return data;
}

export async function toggleClientCanComplete(taskId: string): Promise<any> {
  const { data } = await api.patch(`/tasks/${taskId}/client-complete-toggle`);
  return data;
}

export async function addTaskCommentPublic(taskId: string, message: string, attachmentUrl?: string): Promise<any> {
  const { data } = await publicApi.post(`/tasks/${taskId}/comments/public`, { message, attachmentUrl });
  return data;
}

export async function markTaskCompletePublic(taskId: string): Promise<any> {
  const { data } = await publicApi.patch(`/tasks/${taskId}/complete/public`);
  return data;
}

export async function updateProfile(data: { name?: string; avatarUrl?: string; password?: string; bio?: string; totalProjects?: number; successScore?: number }): Promise<any> {
  const { data: response } = await api.patch('/users/profile', data);
  return response;
}

export async function fetchUserStats(): Promise<{ totalProjects: number; successScore: number }> {
  const { data } = await api.get('/users/stats');
  return data;
}

export async function verifyPassword(password: string): Promise<{ valid: boolean }> {
  const { data } = await api.post('/users/verify-password', { password });
  return data;
}

export { api };

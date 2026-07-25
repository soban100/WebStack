import axios from 'axios';

const api = axios.create({
  baseURL: 'http://127.0.0.1:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

interface User {
  id: string;
  name: string | null;
  email: string;
  role: string;
  avatarUrl: string | null;
  bio: string | null;
  hasSeenOnboarding: boolean;
  totalProjects: number | null;
  successScore: number | null;
  createdAt: string;
}

interface AuthResponse {
  message: string;
  user: User;
  token: string;
}

interface OtpRequiredResponse {
  message: string;
  requireOTP: boolean;
  email: string;
}

export async function login(email: string, password: string): Promise<AuthResponse | OtpRequiredResponse> {
  const { data } = await api.post<AuthResponse | OtpRequiredResponse>('/auth/login', { email, password });
  return data;
}

export async function register(name: string, email: string, password: string): Promise<AuthResponse | OtpRequiredResponse> {
  const { data } = await api.post<AuthResponse | OtpRequiredResponse>('/auth/register', { name, email, password });
  return data;
}

export async function verifyRegistration(email: string, otp: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/verify-registration', { email, otp });
  return data;
}

export async function verifyLogin(email: string, otp: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/verify-login', { email, otp });
  return data;
}

export async function resendOtp(email: string): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>('/auth/resend-otp', { email });
  return data;
}

export async function completeOnboarding(): Promise<void> {
  const token = getToken();
  await api.post('/users/complete-onboarding', {}, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function getToken(): string | null {
  return localStorage.getItem('authToken');
}

export function getUser(): User | null {
  const userStr = localStorage.getItem('user');
  return userStr ? JSON.parse(userStr) : null;
}

export function setToken(token: string): void {
  localStorage.setItem('authToken', token);
}

export function setUser(user: User): void {
  localStorage.setItem('user', JSON.stringify(user));
}

export function clearAuth(): void {
  localStorage.removeItem('authToken');
  localStorage.removeItem('user');
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

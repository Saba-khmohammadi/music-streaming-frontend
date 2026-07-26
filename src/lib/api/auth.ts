import type { User } from '@/types/domain';
import { apiRequest } from './client';

export interface ListenerRegistration {
  displayName: string;
  email: string;
  password: string;
  passwordConfirm: string;
  birthDate: string;
  gender: string;
  privacyAccepted: boolean;
}

export async function login(email: string, password: string): Promise<User> {
  return apiRequest<User>('/auth/login/', { method: 'POST', body: { email, password } });
}

export async function logout(): Promise<void> {
  return apiRequest('/auth/logout/', { method: 'POST' });
}

export async function currentUser(): Promise<User> {
  return apiRequest<User>('/auth/me/');
}

export async function registerListener(payload: ListenerRegistration): Promise<User> {
  return apiRequest<User>('/auth/register/listener/', { method: 'POST', body: payload });
}

export async function registerArtist(payload: {
  artistName: string;
  biography: string;
  email: string;
  password: string;
  passwordConfirm: string;
  sampleWorks: File[];
}): Promise<User> {
  const form = new FormData();
  form.set('artistName', payload.artistName);
  form.set('biography', payload.biography);
  form.set('email', payload.email);
  form.set('password', payload.password);
  form.set('passwordConfirm', payload.passwordConfirm);
  payload.sampleWorks.forEach((file) => form.append('sampleWorks', file));
  return apiRequest<User>('/auth/register/artist/', { method: 'POST', body: form });
}

export async function requestPasswordReset(email: string): Promise<{ detail: string }> {
  return apiRequest('/auth/password-reset/', { method: 'POST', body: { email } });
}

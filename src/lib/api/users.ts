import type { Paginated, User, UserPreferences } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export async function listUsers(search = ''): Promise<User[]> {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  return unwrapResults(await apiRequest<Paginated<User>>(`/users/${query}`));
}

export function getUser(id: string): Promise<User> {
  return apiRequest(`/users/${id}/`);
}

export async function updateMe(changes: { displayName?: string; birthDate?: string | null; gender?: string; avatar?: File | null }): Promise<User> {
  const form = new FormData();
  if (changes.displayName !== undefined) form.set('displayName', changes.displayName);
  if (changes.birthDate !== undefined && changes.birthDate !== null) form.set('birthDate', changes.birthDate);
  if (changes.gender !== undefined) form.set('gender', changes.gender);
  if (changes.avatar) form.set('avatar', changes.avatar);
  return apiRequest('/users/me/', { method: 'PATCH', body: form });
}

export function deleteMe(): Promise<void> {
  return apiRequest('/users/me/', { method: 'DELETE' });
}

export function getPreferences(): Promise<UserPreferences> {
  return apiRequest('/users/me/preferences/');
}

export function updatePreferences(changes: Partial<UserPreferences>): Promise<UserPreferences> {
  return apiRequest('/users/me/preferences/', { method: 'PATCH', body: changes });
}

export function followUser(id: string): Promise<{ following: boolean }> {
  return apiRequest(`/users/${id}/follow/`, { method: 'POST' });
}

export function unfollowUser(id: string): Promise<{ following: boolean }> {
  return apiRequest(`/users/${id}/follow/`, { method: 'DELETE' });
}

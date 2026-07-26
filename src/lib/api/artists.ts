import type { Artist, Paginated } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export async function listArtists(search = ''): Promise<Artist[]> {
  const query = search ? `?search=${encodeURIComponent(search)}` : '';
  return unwrapResults(await apiRequest<Paginated<Artist>>(`/artists/${query}`));
}

export function getArtist(id: string): Promise<Artist> {
  return apiRequest(`/artists/${id}/`);
}

export function getMyArtist(): Promise<Artist> {
  return apiRequest('/artists/me/');
}

export function updateMyArtist(changes: { name?: string; bio?: string }): Promise<Artist> {
  return apiRequest('/artists/me/', { method: 'PATCH', body: changes });
}

export async function pendingArtists(): Promise<Artist[]> {
  return unwrapResults(await apiRequest<Paginated<Artist>>('/artists/pending/'));
}

export function approveArtist(id: string): Promise<Artist> {
  return apiRequest(`/artists/${id}/approve/`, { method: 'POST' });
}

export function rejectArtist(id: string, reason: string): Promise<Artist> {
  return apiRequest(`/artists/${id}/reject/`, { method: 'POST', body: { reason } });
}

export function followArtist(id: string): Promise<{ following: boolean }> {
  return apiRequest(`/artists/${id}/follow/`, { method: 'POST' });
}

export function unfollowArtist(id: string): Promise<{ following: boolean }> {
  return apiRequest(`/artists/${id}/follow/`, { method: 'DELETE' });
}

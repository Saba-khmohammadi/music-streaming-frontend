import type { Album, Paginated } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export async function listAlbums(params: { search?: string; ordering?: string; owned?: boolean } = {}): Promise<Album[]> {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.ordering) query.set('ordering', params.ordering);
  if (params.owned) query.set('owned', 'true');
  const suffix = query.toString() ? `?${query}` : '';
  return unwrapResults(await apiRequest<Paginated<Album>>(`/albums/${suffix}`));
}

export function getAlbum(id: string): Promise<Album> {
  return apiRequest(`/albums/${id}/`);
}

export function createAlbum(form: FormData): Promise<Album> {
  return apiRequest('/albums/', { method: 'POST', body: form });
}

export function updateAlbum(id: string, form: FormData): Promise<Album> {
  return apiRequest(`/albums/${id}/`, { method: 'PATCH', body: form });
}

export function deleteAlbum(id: string): Promise<void> {
  return apiRequest(`/albums/${id}/`, { method: 'DELETE' });
}

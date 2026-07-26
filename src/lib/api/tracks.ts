import type { Paginated, Track } from '@/types/domain';
import { apiRequest, apiUrl } from './client';
import { unwrapResults } from './types';

export async function listTracks(params: { search?: string; ordering?: string; owned?: boolean } = {}): Promise<Track[]> {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  if (params.ordering) query.set('ordering', params.ordering);
  if (params.owned) query.set('owned', 'true');
  const suffix = query.toString() ? `?${query}` : '';
  return unwrapResults(await apiRequest<Paginated<Track>>(`/tracks/${suffix}`));
}

export function getTrack(id: string): Promise<Track> {
  return apiRequest(`/tracks/${id}/`);
}

export function createTrack(form: FormData): Promise<Track> {
  return apiRequest('/tracks/', { method: 'POST', body: form });
}

export function updateTrack(id: string, form: FormData): Promise<Track> {
  return apiRequest(`/tracks/${id}/`, { method: 'PATCH', body: form });
}

export function deleteTrack(id: string): Promise<void> {
  return apiRequest(`/tracks/${id}/`, { method: 'DELETE' });
}

export function authorizePlayback(id: string): Promise<{ eventId: string; streamUrl: string }> {
  return apiRequest(`/tracks/${id}/play/`, { method: 'POST' });
}

export function downloadUrl(id: string): string {
  return apiUrl(`/tracks/${id}/download/`);
}

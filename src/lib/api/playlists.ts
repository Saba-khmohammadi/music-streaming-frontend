import type { Paginated, Playlist } from '@/types/domain';
import { apiRequest } from './client';
import { unwrapResults } from './types';

export async function listPlaylists(): Promise<Playlist[]> {
  return unwrapResults(await apiRequest<Paginated<Playlist>>('/playlists/'));
}

export function createPlaylist(title: string): Promise<Playlist> {
  return apiRequest('/playlists/', { method: 'POST', body: { title } });
}

export function renamePlaylist(id: string, title: string): Promise<Playlist> {
  return apiRequest(`/playlists/${id}/`, { method: 'PATCH', body: { title } });
}

export function deletePlaylist(id: string): Promise<void> {
  return apiRequest(`/playlists/${id}/`, { method: 'DELETE' });
}

export function addTracks(id: string, trackIds: string[]): Promise<Playlist> {
  return apiRequest(`/playlists/${id}/add_tracks/`, { method: 'POST', body: { trackIds } });
}

export function removeTrack(id: string, trackId: string): Promise<Playlist> {
  return apiRequest(`/playlists/${id}/tracks/${trackId}/`, { method: 'DELETE' });
}

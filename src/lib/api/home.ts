import type { Album, Playlist, Track } from '@/types/domain';
import { apiRequest } from './client';

export interface HomeData {
  recentlyPlayed: Track[];
  latestAlbums: Album[];
  trendingTracks: Track[];
  earlyAccess: Track[];
  recentPlaylists: Playlist[];
}

export function getHome(): Promise<HomeData> {
  return apiRequest('/home/');
}

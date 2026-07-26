import { describe, expect, it } from 'vitest';
import type { Album, Artist, Track } from '@/types/domain';
import { filterAlbums, filterTracks, sortAlbums, sortTracks } from './search';

const artists: Artist[] = [
  { id: 'artist-1', name: 'Arash Band', bio: '', verified: true, status: 'approved', avatarUrl: '', followers: 0, monthlyListeners: 0, monthlyStreams: 0, sampleWorks: [] },
  { id: 'artist-2', name: 'Nila Wave', bio: '', verified: true, status: 'approved', avatarUrl: '', followers: 0, monthlyListeners: 0, monthlyStreams: 0, sampleWorks: [] },
];
const tracks: Track[] = [
  { id: 'track-1', title: 'Tehran Morning', artistId: 'artist-1', albumId: 'album-1', coverUrl: '', duration: 214, releaseDate: '2026-03-20', listeners: 5100, streams: 12800, genre: 'Pop' },
  { id: 'track-2', title: 'Cafe Rain', artistId: 'artist-2', albumId: 'album-2', coverUrl: '', duration: 193, releaseDate: '2026-01-05', listeners: 3100, streams: 6500, genre: 'Ambient' },
];
const albums: Album[] = [
  { id: 'album-1', title: 'Electric City', artistId: 'artist-1', coverUrl: '', releaseDate: '2026-04-06', genre: 'Electronic Pop', trackIds: ['track-1'], type: 'album' },
  { id: 'album-2', title: 'Quiet Nights', artistId: 'artist-2', coverUrl: '', releaseDate: '2025-12-15', genre: 'Ambient', trackIds: ['track-2'], type: 'album' },
];

describe('library search and sorting', () => {
  it('finds tracks by track title', () => expect(filterTracks(tracks, artists, 'Morning').map((track) => track.id)).toContain('track-1'));
  it('finds tracks by artist name', () => expect(filterTracks(tracks, artists, 'Nila').length).toBeGreaterThan(0));
  it('sorts tracks by listeners descending', () => expect(sortTracks(tracks, 'listeners')[0].listeners).toBeGreaterThanOrEqual(sortTracks(tracks, 'listeners')[1].listeners));
  it('sorts albums by newest release first', () => expect(new Date(sortAlbums(albums, 'releaseDate', tracks)[0].releaseDate).getTime()).toBeGreaterThanOrEqual(new Date(sortAlbums(albums, 'releaseDate', tracks)[1].releaseDate).getTime()));
  it('filters albums by genre or title', () => expect(filterAlbums(albums, artists, 'Ambient').map((album) => album.id)).toContain('album-2'));
});

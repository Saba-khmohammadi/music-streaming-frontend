import type { Artist, Track } from '@/types/domain';

export interface ArtistMonthlyStats {
  monthlyListeners: number;
  monthlyStreams: number;
  streamers: number;
}

export const trackStreamCount = (track: Pick<Track, 'streams' | 'listeners'>) => {
  const streams = Number(track.streams ?? 0);
  if (Number.isFinite(streams)) return streams;

  const listeners = Number(track.listeners ?? 0);
  return Number.isFinite(listeners) ? listeners : 0;
};

export const getArtistMonthlyStats = (
  artistId: string,
  tracks: Pick<Track, 'artistId' | 'streams' | 'listeners'>[],
): ArtistMonthlyStats => {
  const streamers = tracks
    .filter((track) => track.artistId === artistId)
    .reduce((sum, track) => sum + trackStreamCount(track), 0);

  return {
    // In this project listeners are required to be non-unique plays too.
    // So one user listening to the same artist 3 times counts as 3 listeners/streamers.
    monthlyListeners: streamers,
    monthlyStreams: streamers,
    streamers,
  };
};

export const getArtistUniqueStreamerCount = (
  artistId: string,
  tracks: Pick<Track, 'artistId' | 'uniqueStreamerIds'>[],
) => {
  const uniqueStreamerIds = new Set<string>();

  tracks
    .filter((track) => track.artistId === artistId)
    .forEach((track) => {
      (track.uniqueStreamerIds ?? []).forEach((streamerId) => {
        if (streamerId) uniqueStreamerIds.add(streamerId);
      });
    });

  return uniqueStreamerIds.size;
};

export const syncArtistsMonthlyStats = <T extends Artist>(artists: T[], tracks: Track[]) =>
  artists.map((artist) => {
    const stats = getArtistMonthlyStats(artist.id, tracks);

    if (
      artist.monthlyListeners === stats.monthlyListeners &&
      artist.monthlyStreams === stats.monthlyStreams
    ) {
      return artist;
    }

    return {
      ...artist,
      monthlyListeners: stats.monthlyListeners,
      monthlyStreams: stats.monthlyStreams,
    };
  });

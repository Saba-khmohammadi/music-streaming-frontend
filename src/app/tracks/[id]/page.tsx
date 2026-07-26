'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { getTrack } from '@/lib/api/tracks';
import type { Track } from '@/types/domain';

export default function TrackPage({ params }: { params: { id: string } }) {
  const [track, setTrack] = useState<Track | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void getTrack(params.id).then(setTrack).catch((reason) => setError(reason instanceof Error ? reason.message : 'Track not found.'));
  }, [params.id]);

  if (!track) {
    return (
      <AppShell>
        <PageHeader title={error ? 'Track unavailable' : 'Loading track…'} description={error || undefined} />
        {error ? (
          <div className="premium-upgrade-card">
            <div className="upgrade-icon"><i className="fas fa-crown"></i></div>
            <div className="upgrade-content"><h2>This track may require Gold Early Access</h2><p>{error}</p></div>
            <Link className="premium-btn-upgrade" href="/settings">View plans</Link>
          </div>
        ) : null}
        <Link className="btn" href="/library">Back to Library</Link>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader title={track.title} description={`By ${track.artistName || 'Unknown Artist'}`} />
      <div style={{ marginBottom: 24 }}><TrackCard track={track} queueIds={[track.id]} /></div>
      {track.albumId ? (
        <div className="card"><h3>Album</h3><Link className="btn" href={`/albums/${track.albumId}`}>{track.albumTitle || 'View album'}</Link></div>
      ) : null}
    </AppShell>
  );
}

'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import {
  canUserAccessEarlyRelease,
  isEarlyAccessActive,
  syncExpiredEarlyAccess
} from '@/lib/earlyAccess';
import { getCollection } from '@/lib/storage';
import type { Album, Artist, Track } from '@/types/domain';

export default function TrackPage({
  params,
}: {
  params: { id: string };
}) {
  const { currentUser } = useAuth();

  useEffect(() => {
    syncExpiredEarlyAccess();
  }, []);

  const tracks = getCollection('tracks') as Track[];
  const artists = getCollection('artists') as Artist[];
  const albums = getCollection('albums') as Album[];

  const track = tracks.find((item) => item.id === params.id);

  if (!track) {
    return (
      <AppShell>
        <PageHeader title="Track not found" />
        <Link className="btn" href="/library">
          Back to Library
        </Link>
      </AppShell>
    );
  }

  const isEarly = isEarlyAccessActive(track);

  if (
    isEarly &&
    !canUserAccessEarlyRelease(currentUser)
  ) {
    return (
      <AppShell>
        <PageHeader
          title="Gold Early Access"
          description="This release is currently available only for Gold users."
        />

        <div className="premium-upgrade-card">
          <h2>This track isn&apos;t public yet.</h2>
          <p>
            Upgrade to Gold or wait until the Early Access period ends.
          </p>

          <Link className="premium-btn-upgrade" href="/settings">
            Upgrade
          </Link>
        </div>
      </AppShell>
    );
  }

  const artist = artists.find(a => a.id === track.artistId);
  const album = albums.find(a => a.id === track.albumId);

  return (
    <AppShell>
      <PageHeader
        title={track.title}
        description={
          artist
            ? `By ${artist.name}`
            : 'Unknown Artist'
        }
      />

      <div style={{ marginBottom: 24 }}>
        <TrackCard
          track={track}
          queueIds={[track.id]}
        />
      </div>

      {album && (
        <div className="card">
          <h3>Album</h3>

          <Link
            className="btn"
            href={`/albums/${album.id}`}
          >
            {album.title}
          </Link>
        </div>
      )}
    </AppShell>
  );
}
'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AlbumCard from '@/components/AlbumCard';
import AppShell from '@/components/AppShell';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { listAlbums } from '@/lib/api/albums';
import { listTracks } from '@/lib/api/tracks';
import { canAccessEarlyRelease } from '@/lib/rules';
import type { Album, Track } from '@/types/domain';

function remaining(value: { releaseDateTime?: string; releaseDate: string }, now: number): string {
  const timestamp = new Date(value.releaseDateTime || value.releaseDate).getTime();
  const seconds = Math.max(0, Math.ceil((timestamp - now) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function EarlyAccessPage() {
  const { currentUser, artists } = useAuth();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void Promise.all([listAlbums(), listTracks()]).then(([nextAlbums, nextTracks]) => { setAlbums(nextAlbums); setTracks(nextTracks); });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const earlyAlbums = useMemo(() => albums.filter((album) => album.isEarlyAccess || new Date(album.releaseDateTime || album.releaseDate).getTime() > now), [albums, now]);
  const earlySingles = useMemo(() => tracks.filter((track) => (track.isEarlyAccess || new Date(track.releaseDateTime || track.releaseDate).getTime() > now) && !track.albumId), [tracks, now]);

  if (!currentUser) return <AppShell><div /></AppShell>;
  if (!canAccessEarlyRelease(currentUser.subscription)) {
    return (
      <AppShell>
        <PageHeader title="Early Access" description="New songs and albums are available here for Gold users only before public release." />
        <div className="premium-upgrade-card">
          <div className="upgrade-icon"><i className="fas fa-crown"></i></div>
          <div className="upgrade-content"><h2>Gold membership required</h2><p>Upgrade to Gold to see new uploads before they appear in the public music library.</p></div>
          <Link className="premium-btn-upgrade" href="/settings">Upgrade Now</Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader title="Early Access" description="Gold users can see scheduled releases here before they move automatically to the public library." actions={<span className="premium-badge-early">Gold Only</span>} />
      {earlyAlbums.length || earlySingles.length ? (
        <>
          {earlyAlbums.length ? <><div className="section-title"><h2>Early Access Albums</h2></div><div className="grid cols-4">{earlyAlbums.map((album) => <div key={album.id}><AlbumCard album={album} artist={artists.find((artist) => artist.id === album.artistId)} /><p className="muted" style={{ marginTop: 8 }}>Moves to library in {remaining(album, now)}</p></div>)}</div></> : null}
          {earlySingles.length ? <><div className="section-title"><h2>Early Access Singles</h2></div><div className="grid">{earlySingles.map((track) => <div key={track.id}><TrackCard track={track} queueIds={earlySingles.map((item) => item.id)} /><p className="muted" style={{ marginTop: 8 }}>Moves to library in {remaining(track, now)}</p></div>)}</div></> : null}
        </>
      ) : <EmptyState title="No active Early Access releases" description="When an artist schedules a new release, Gold users will see it here before public availability." />}
    </AppShell>
  );
}

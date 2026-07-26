'use client';

import { useEffect, useState } from 'react';
import AlbumCard from '@/components/AlbumCard';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { canSeeAnalytics } from '@/lib/rules';
import { followArtist, getArtist, unfollowArtist } from '@/lib/api/artists';
import { listAlbums } from '@/lib/api/albums';
import { listTracks } from '@/lib/api/tracks';
import { getArtistReport } from '@/lib/api/reports';
import { formatNumber } from '@/lib/format';
import type { Album, Artist, ArtistReport, Track } from '@/types/domain';

export default function ArtistProfilePage({ params }: { params: { id: string } }) {
  const { currentUser, refreshSession, isReady } = useAuth();
  const [artist, setArtist] = useState<Artist | null>(null);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [report, setReport] = useState<ArtistReport | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([getArtist(params.id), listAlbums(), listTracks()])
      .then(([nextArtist, nextAlbums, nextTracks]) => {
        setArtist(nextArtist); setAlbums(nextAlbums); setTracks(nextTracks);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Artist not found.'));
  }, [params.id]);

  useEffect(() => {
    if (!currentUser || !artist) return;
    if (currentUser.artistId === artist.id || canSeeAnalytics(currentUser.role, currentUser.subscription)) {
      void getArtistReport().then(setReport).catch(() => undefined);
    }
  }, [artist, currentUser]);

  if (!isReady || (!artist && !error)) return <AppShell><PageHeader title="Loading artist..." /></AppShell>;
  if (!artist) return <AppShell><PageHeader title="Artist not found" description={error} /></AppShell>;

  const artistAlbums = albums.filter((album) => album.artistId === artist.id);
  const artistTracks = tracks.filter((track) => track.artistId === artist.id);
  const followed = currentUser?.followedArtistIds?.includes(artist.id) ?? false;
  const isOwnArtistProfile = currentUser?.artistId === artist.id;
  const showAnalytics = currentUser ? canSeeAnalytics(currentUser.role, currentUser.subscription) || isOwnArtistProfile : false;
  const monthlyListeners = report?.uniqueListeners ?? artist.monthlyListeners;
  const monthlyStreams = report?.streams ?? artist.monthlyStreams;

  const toggleFollow = async () => {
    if (!currentUser || isOwnArtistProfile) return;
    try {
      if (followed) await unfollowArtist(artist.id);
      else await followArtist(artist.id);
      setArtist((value) => value ? { ...value, followers: Math.max(0, value.followers + (followed ? -1 : 1)) } : value);
      await refreshSession();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update follow status.');
    }
  };

  return (
    <AppShell>
      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 16 }}>{error}</div> : null}
      <section className="card profile-hero">
        <img src={artist.avatarUrl || '/icons/icon-192.svg'} alt={artist.name} />
        <div>
          <h1 className="page-title">{artist.name}</h1>
          <p className="page-description">{artist.bio}</p>
          {artist.verified ? <span className="badge success">✓ Verified Artist Badge</span> : <span className="badge warning">{artist.status === 'rejected' ? 'Rejected' : 'Pending approval'}</span>}
        </div>
        <button className="btn primary" onClick={() => void toggleFollow()} disabled={!currentUser || isOwnArtistProfile}>
          {isOwnArtistProfile ? 'Your artist profile' : followed ? 'Unfollow' : 'Follow artist'}
        </button>
      </section>

      <section className="stats" style={{ marginTop: 18 }}>
        <div className="stat"><strong>{formatNumber(artist.followers)}</strong><span className="muted">Followers</span></div>
        {showAnalytics ? (
          <>
            <div className="stat"><strong>{formatNumber(monthlyListeners)}</strong><span className="muted">Monthly listeners</span></div>
            <div className="stat"><strong>{formatNumber(monthlyStreams)}</strong><span className="muted">Monthly streams</span></div>
          </>
        ) : (
          <>
            <div className="stat"><strong>Gold only</strong><span className="muted">Monthly listeners</span></div>
            <div className="stat"><strong>Gold only</strong><span className="muted">Monthly streams</span></div>
          </>
        )}
        <div className="stat"><strong>{artist.status}</strong><span className="muted">Verification status</span></div>
      </section>

      {artist.bio?.trim() ? (
        <section className="card" style={{ marginTop: 18 }}>
          <div className="section-title" style={{ marginTop: 0 }}><h2>Biography</h2></div>
          <p className="page-description" style={{ margin: 0 }}>{artist.bio}</p>
        </section>
      ) : null}

      {showAnalytics ? <div className="card highlight" style={{ marginTop: 18 }}><h2>Analytics access</h2><p className="muted">Listener and stream statistics for this artist are visible.</p></div> : null}

      <div className="section-title"><h2>Albums and Singles</h2></div>
      <div className="grid cols-3">{artistAlbums.map((album) => <AlbumCard key={album.id} album={album} artist={artist} />)}</div>

      <div className="section-title"><h2>All Tracks</h2></div>
      <div className="grid">{artistTracks.map((track) => <TrackCard key={track.id} track={track} queueIds={artistTracks.map((item) => item.id)} />)}</div>
    </AppShell>
  );
}

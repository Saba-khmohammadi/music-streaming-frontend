'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AlbumCard from '@/components/AlbumCard';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import TrackCard from '@/components/TrackCard';
import { useAuth } from '@/context/AuthContext';
import { getHome, type HomeData } from '@/lib/api/home';
import { canAccessEarlyRelease, subscriptionLabels } from '@/lib/rules';
import { formatNumber } from '@/lib/format';

const initialHome: HomeData = {
  recentlyPlayed: [],
  latestAlbums: [],
  trendingTracks: [],
  earlyAccess: [],
  recentPlaylists: [],
  recommendedTracks: [],
};
export default function HomePage() {
  const { currentUser, artists } = useAuth();
  const [data, setData] = useState<HomeData>(initialHome);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void getHome().then((value) => {
      if (!cancelled) setData(value);
    }).catch((reason) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load home.');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  if (!currentUser) return <AppShell><div /></AppShell>;

  return (
    <AppShell>
      <PageHeader
        title={`Hello, ${currentUser.displayName}`}
        description="Your personalized music dashboard."
        actions={<span className="premium-badge-gold">Subscription: {subscriptionLabels[currentUser.subscription]}</span>}
      />

      {error ? <div className="card" style={{ borderColor: 'rgba(239,68,68,.45)', marginBottom: 18 }}>{error}</div> : null}

      <section className="premium-stats-grid">
        <div className="premium-stat-card"><strong>{formatNumber(currentUser.dailyStreams)}</strong><span className="muted">Streams today</span></div>
        <div className="premium-stat-card"><strong>{formatNumber(currentUser.followers)}</strong><span className="muted">Followers</span></div>
        <div className="premium-stat-card"><strong>{formatNumber(currentUser.following)}</strong><span className="muted">Following</span></div>
        <div className="premium-stat-card"><strong>{currentUser.role}</strong><span className="muted">Current role</span></div>
      </section>

      {canAccessEarlyRelease(currentUser.subscription) ? (
        <>
          <div className="premium-section-title"><h2>Early Access Gold</h2><Link className="btn-ghost-small" href="/early-access">View All</Link></div>
          {data.earlyAccess.length ? (
            <div className="grid">
              {data.earlyAccess.slice(0, 4).map((track) => <TrackCard key={track.id} track={track} queueIds={data.earlyAccess.map((item) => item.id)} />)}
            </div>
          ) : (
            <div className="card"><p className="muted">{loading ? 'Loading early releases…' : 'No active Early Access releases right now.'}</p></div>
          )}
        </>
      ) : (
        <div className="premium-upgrade-card">
          <div className="upgrade-icon"><i className="fas fa-crown"></i></div>
          <div className="upgrade-content"><h2>Unlock Early Access</h2><p>Gold members can hear new songs and albums before they become public.</p></div>
          <Link className="premium-btn-upgrade" href="/settings">Upgrade Now</Link>
        </div>
      )}

      <div className="premium-section-title"><h2>Recently Played Playlists</h2><Link className="btn-ghost-small" href="/playlists">View All</Link></div>
      <div className="premium-grid-playlists">
        {data.recentPlaylists.map((playlist) => (
          <Link className="premium-playlist-card" key={playlist.id} href="/playlists">
            <img src={playlist.coverUrl || '/icons/icon-192.svg'} alt={playlist.title} />
            <h3>{playlist.title}</h3>
            <p>{playlist.trackIds.length} tracks</p>
          </Link>
        ))}
        {!loading && !data.recentPlaylists.length ? <div className="card"><p className="muted">No playlists yet.</p></div> : null}
      </div>

      <div className="premium-section-title"><h2>Latest Public Albums</h2><Link className="btn-ghost-small" href="/library">View All</Link></div>
      <div className="premium-grid-albums">
        {data.latestAlbums.map((album) => <AlbumCard key={album.id} album={album} artist={artists.find((artist) => artist.id === album.artistId)} />)}
      </div>
      <div className="premium-section-title">
  <h2>Recommended For You</h2>
</div>

  <div className="grid">
    {data.recommendedTracks.map((track) => (
      <TrackCard
        key={track.id}
        track={track}
        queueIds={data.recommendedTracks.map((item) => item.id)}
      />
    ))}
    {!loading && !data.recommendedTracks.length ? (
      <div className="card">
        <p className="muted">No recommendations available yet.</p>
      </div>
    ) : null}
  </div>
      <div className="premium-section-title"><h2>Popular Public Tracks</h2><Link className="btn-ghost-small" href="/library">View All</Link></div>
      <div className="grid">
        {data.trendingTracks.map((track) => <TrackCard key={track.id} track={track} queueIds={data.trendingTracks.map((item) => item.id)} />)}
      </div>
    </AppShell>
  );
}

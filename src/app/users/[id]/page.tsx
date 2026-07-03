'use client';

import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/format';
import { displayRoleLabel, displaySubscriptionLabel } from '@/lib/rules';

export default function UserPublicProfilePage({ params }: { params: { id: string } }) {
  const { currentUser, users, artists, toggleFollowUser, isReady } = useAuth();

  if (!isReady) return <AppShell><PageHeader title="Loading user..." /></AppShell>;

  const profileUser = users.find((user) => user.id === params.id);

  if (!profileUser) {
    return (
      <AppShell>
        <PageHeader title="User not found" description="This user profile does not exist or was removed." />
      </AppShell>
    );
  }

  if (!currentUser) return <AppShell><div /></AppShell>;

  const followedUserIds = currentUser.followedUserIds ?? [];
  const isSelf = currentUser.id === profileUser.id;
  const isFollowing = followedUserIds.includes(profileUser.id);
  const language = currentUser.preferences.language;
  const today = new Date().toISOString().slice(0, 10);
  const displayedDailyStreams = profileUser.dailyStreamsDate && profileUser.dailyStreamsDate !== today ? 0 : profileUser.dailyStreams;
  const followedUsers = (profileUser.followedUserIds ?? [])
    .map((id) => users.find((user) => user.id === id))
    .filter(Boolean)
    .slice(0, 6);
  const followedArtists = (profileUser.followedArtistIds ?? [])
    .map((id) => artists.find((artist) => artist.id === id))
    .filter(Boolean)
    .slice(0, 6);

  return (
    <AppShell>
      <section className="card profile-hero">
        <img src={profileUser.avatarUrl} alt={profileUser.displayName} />
        <div>
          <h1 className="page-title">{profileUser.displayName}</h1>
          <p className="page-description">@{profileUser.username}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge">Role: {displayRoleLabel(profileUser.role, language)}</span>
            {profileUser.role !== 'artist' ? (
              <span className="badge">Subscription: {displaySubscriptionLabel(profileUser.subscription, language)}</span>
            ) : null}
            {profileUser.verifiedArtist ? <span className="badge success">Verified artist</span> : null}
            {isSelf ? <span className="badge warning">This is your profile</span> : null}
          </div>
        </div>
        <button
          className={isFollowing ? 'btn ghost' : 'btn primary'}
          disabled={isSelf}
          onClick={() => toggleFollowUser(profileUser.id)}
        >
          {isSelf ? 'Your account' : isFollowing ? 'Unfollow' : 'Follow'}
        </button>
      </section>

      <section className="stats" style={{ marginTop: 18 }}>
        <div className="stat"><strong>{formatNumber(profileUser.followers)}</strong><span className="muted">Followers</span></div>
        <div className="stat"><strong>{formatNumber(profileUser.following)}</strong><span className="muted">Following</span></div>
        <div className="stat"><strong>{formatNumber(displayedDailyStreams)}</strong><span className="muted">Daily streams</span></div>
        <div className="stat"><strong>{profileUser.dailyStreamsDate || 'Today'}</strong><span className="muted">Stream date</span></div>
      </section>

      <div className="section-title"><h2>Following users</h2></div>
      {followedUsers.length ? (
        <div className="grid cols-3">
          {followedUsers.map((user) => user ? (
            <Link key={user.id} className="card compact-user-link" href={`/users/${user.id}`}>
              <img src={user.avatarUrl} alt={user.displayName} />
              <div>
                <strong>{user.displayName}</strong>
                <p className="muted">@{user.username}</p>
              </div>
            </Link>
          ) : null)}
        </div>
      ) : (
        <div className="card"><p className="muted">No followed users yet.</p></div>
      )}

      <div className="section-title"><h2>Following artists</h2></div>
      {followedArtists.length ? (
        <div className="grid cols-3">
          {followedArtists.map((artist) => artist ? (
            <Link key={artist.id} className="card compact-user-link" href={`/artists/${artist.id}`}>
              <img src={artist.avatarUrl} alt={artist.name} />
              <div>
                <strong>{artist.name}</strong>
                <p className="muted">Artist profile</p>
              </div>
            </Link>
          ) : null)}
        </div>
      ) : (
        <div className="card"><p className="muted">No followed artists yet.</p></div>
      )}

      <div style={{ marginTop: 18 }}>
        <Link className="btn ghost" href="/users">Back to users</Link>
      </div>
    </AppShell>
  );
}

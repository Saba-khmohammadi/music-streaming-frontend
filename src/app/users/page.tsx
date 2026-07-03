'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { formatNumber } from '@/lib/format';
import { displayRoleLabel } from '@/lib/rules';

export default function UsersPage() {
  const { currentUser, users, toggleFollowUser } = useAuth();
  const [query, setQuery] = useState('');

  const visibleUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return users
      .filter((user) => user.role === 'listener' || user.role === 'artist')
      .filter((user) => {
        if (!normalizedQuery) return true;
        return (
          user.displayName.toLowerCase().includes(normalizedQuery) ||
          user.username.toLowerCase().includes(normalizedQuery) ||
          user.role.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => {
        if (a.id === currentUser?.id) return -1;
        if (b.id === currentUser?.id) return 1;
        return b.followers - a.followers;
      });
  }, [currentUser?.id, query, users]);

  if (!currentUser) return <AppShell><div /></AppShell>;

  const followedUserIds = currentUser.followedUserIds ?? [];
  const language = currentUser.preferences.language;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <AppShell>
      <PageHeader
        title="Users"
        description="Browse listeners and artists, view their public stats, and follow or unfollow them."
      />

      <section className="card" style={{ marginBottom: 18 }}>
        <div className="section-title" style={{ marginTop: 0 }}>
          <h2>Find users to follow</h2>
        </div>
        <div className="form-row">
          <label className="label">Search by name, username, or role</label>
          <input
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search users..."
          />
        </div>
      </section>

      <div className="grid cols-3">
        {visibleUsers.map((user) => {
          const isSelf = user.id === currentUser.id;
          const isFollowing = followedUserIds.includes(user.id);
          const displayedDailyStreams = user.dailyStreamsDate && user.dailyStreamsDate !== today ? 0 : user.dailyStreams;

          return (
            <article key={user.id} className="card user-card">
              <div className="user-card-header">
                <img src={user.avatarUrl} alt={user.displayName} />
                <div>
                  <h3>{user.displayName}</h3>
                  <p className="muted">@{user.username}</p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <span className="badge">{displayRoleLabel(user.role, language)}</span>
                {user.verifiedArtist ? <span className="badge success">Verified artist</span> : null}
                {isSelf ? <span className="badge warning">You</span> : null}
              </div>

              <div className="mini-stats-grid">
                <div><strong>{formatNumber(user.followers)}</strong><span className="muted">Followers</span></div>
                <div><strong>{formatNumber(user.following)}</strong><span className="muted">Following</span></div>
                <div><strong>{formatNumber(displayedDailyStreams)}</strong><span className="muted">Daily streams</span></div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
                <Link className="btn ghost" href={`/users/${user.id}`}>View profile</Link>
                <button
                  className={isFollowing ? 'btn ghost' : 'btn primary'}
                  disabled={isSelf}
                  onClick={() => toggleFollowUser(user.id)}
                >
                  {isSelf ? 'Your account' : isFollowing ? 'Unfollow' : 'Follow'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}

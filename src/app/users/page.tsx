"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { formatNumber } from "@/lib/format";
import { displayRoleLabel } from "@/lib/rules";

const getTodayKey = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function UsersPage() {
  const { currentUser, users, toggleFollowUser } = useAuth();
  const [query, setQuery] = useState("");

  const visibleUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return users
      .filter((user) => user.role === "listener" || user.role === "artist")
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
        const aFollowers = users.filter((item) =>
          (item.followedUserIds ?? []).includes(a.id),
        ).length;
        const bFollowers = users.filter((item) =>
          (item.followedUserIds ?? []).includes(b.id),
        ).length;
        return bFollowers - aFollowers;
      });
  }, [currentUser?.id, query, users]);

  if (!currentUser)
    return (
      <AppShell>
        <div />
      </AppShell>
    );

  const followedUserIds = currentUser.followedUserIds ?? [];
  const language = currentUser.preferences.language;
  const today = getTodayKey();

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
          const displayedDailyStreams =
            user.dailyStreamsDate && user.dailyStreamsDate !== today
              ? 0
              : user.dailyStreams;
          const followersCount = users.filter((item) =>
            (item.followedUserIds ?? []).includes(user.id),
          ).length;
          const followingCount = (user.followedUserIds ?? []).filter((id) =>
            users.some((item) => item.id === id),
          ).length;

          return (
            <article key={user.id} className="card user-card">
              <div className="user-card-header">
                <img src={user.avatarUrl} alt={user.displayName} />
                <div>
                  <h3>
                    {user.displayName}
                    {user.verifiedArtist && (
                      <i className="fas fa-check-circle verified-icon" title="Verified Artist"></i>
                    )}
                  </h3>
                  <p className="muted">@{user.username}</p>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <Link 
                className="btn-premium btn-view" 
                href={`/users/${user.id}`} 
                title="View Profile"
              >
                <i className="fas fa-eye" style={{ margin: 0 }}></i>
              </Link>
              <button
                  className={`btn-premium ${isSelf ? "btn-self" : isFollowing ? "btn-unfollow" : "btn-follow"}`}
                  disabled={isSelf}
                  onClick={() => toggleFollowUser(user.id)}
                  title={isSelf ? "This is you" : isFollowing ? "Unfollow" : "Follow"}
                  style={{ minWidth: "42px" }}
                >
                  {isSelf ? (
                    /* 👑 آیکون تاج یا ستاره برای اکانت خودت */
                    <i className="fas fa-crown" style={{ color: "#fbbf24", margin: 0 }}></i>
                  ) : isFollowing ? (
                    <i className="fas fa-user-minus" style={{ margin: 0 }}></i>
                  ) : (
                    <i className="fas fa-user-plus" style={{ margin: 0 }}></i>
                  )}
                </button>
              </div>

              <div className="mini-stats-grid">
                <div>
                  <strong>{formatNumber(followersCount)}</strong>
                  <span className="muted">Followers</span>
                </div>
                <div>
                  <strong>{formatNumber(followingCount)}</strong>
                  <span className="muted">Following</span>
                </div>
                <div>
                  <strong>{formatNumber(displayedDailyStreams)}</strong>
                  <span className="muted">Daily streams</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}

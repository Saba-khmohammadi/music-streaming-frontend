"use client";

import Link from "next/link";
import AppShell from "@/components/AppShell";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { formatNumber } from "@/lib/format";
import { dailyStreamLimit, displayRoleLabel, displaySubscriptionLabel } from "@/lib/rules";
import type { User } from "@/types/domain";

const getTodayKey = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function UserLinkCard({ user }: { user: User }) {
  return (
    <Link
      key={user.id}
      className="card compact-user-link"
      href={`/users/${user.id}`}
    >
      <img src={user.avatarUrl} alt={user.displayName} />
      <div>
        <strong>{user.displayName}</strong>
        <p className="muted">@{user.username}</p>
      </div>
    </Link>
  );
}

export default function UserPublicProfilePage({
  params,
}: {
  params: { id: string };
}) {
  const { currentUser, users, artists, toggleFollowUser, isReady } = useAuth();

  if (!isReady)
    return (
      <AppShell>
        <PageHeader title="Loading user..." />
      </AppShell>
    );

  const profileUser = users.find((user) => user.id === params.id);

  if (!profileUser) {
    return (
      <AppShell>
        <PageHeader
          title="User not found"
          description="This user profile does not exist or was removed."
        />
      </AppShell>
    );
  }

  if (!currentUser)
    return (
      <AppShell>
        <div />
      </AppShell>
    );

  const followedUserIds = currentUser.followedUserIds ?? [];
  const isSelf = currentUser.id === profileUser.id;
  const isFollowing = followedUserIds.includes(profileUser.id);
  const language = currentUser.preferences.language;
  const today = getTodayKey();
  const displayedDailyStreams =
    profileUser.dailyStreamsDate && profileUser.dailyStreamsDate !== today
      ? 0
      : profileUser.dailyStreams;
  const streamLimit = dailyStreamLimit(profileUser.subscription);
  const streamLimitLabel = Number.isFinite(streamLimit)
    ? ` / ${formatNumber(streamLimit)}`
    : "";
  const followingUsers = (profileUser.followedUserIds ?? [])
    .map((id) => users.find((user) => user.id === id))
    .filter(Boolean) as User[];
  const followerUsers = users.filter((user) =>
    (user.followedUserIds ?? []).includes(profileUser.id),
  );
  const followedArtists = (profileUser.followedArtistIds ?? [])
    .map((id) => artists.find((artist) => artist.id === id))
    .filter(Boolean);
  const linkedArtist = profileUser.artistId
    ? artists.find((artist) => artist.id === profileUser.artistId)
    : undefined;
  const artistBiography = linkedArtist?.bio?.trim();

  return (
    <AppShell>
      <section className="card profile-hero">
        <img src={profileUser.avatarUrl} alt={profileUser.displayName} />
        <div>
          <h1 className="page-title">{profileUser.displayName}</h1>
          <p className="page-description">@{profileUser.username}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span className="badge">
               <i className="fas fa-user-tag"></i> {displayRoleLabel(profileUser.role, language)}
            </span>
            
            {profileUser.verifiedArtist && (
              <span className="badge success">
                <i className="fas fa-check-circle"></i> Verified
              </span>
            )}

            {profileUser.role !== "artist" && (
              <span className="badge">
                <i className="fas fa-star"></i> {displaySubscriptionLabel(profileUser.subscription, language)}
              </span>
            )}
          </div>
        </div>
        <button
          className={`btn-premium ${isSelf ? "btn-self" : isFollowing ? "btn-unfollow" : "btn-follow"}`}
          disabled={isSelf}
          onClick={() => toggleFollowUser(profileUser.id)}
        >
          {isSelf ? (
            <> <i className="fas fa-user-circle"></i> Your account </>
          ) : isFollowing ? (
            <> <i className="fas fa-user-minus"></i> Unfollow </>
          ) : (
            <> <i className="fas fa-user-plus"></i> Follow </>
          )}
        </button>
      </section>

      <section className="stats" style={{ marginTop: 18 }}>
        <div className="stat">
          <strong>{formatNumber(followerUsers.length)}</strong>
          <span className="muted">Followers</span>
        </div>
        <div className="stat">
          <strong>{formatNumber(followingUsers.length)}</strong>
          <span className="muted">Following</span>
        </div>
        <div className="stat">
          <strong>
            {formatNumber(displayedDailyStreams)}
            {streamLimitLabel}
          </strong>
          <span className="muted">Daily streams</span>
        </div>
        <div className="stat">
          <strong>{profileUser.dailyStreamsDate || "Today"}</strong>
          <span className="muted">Stream date</span>
        </div>
      </section>

      {artistBiography ? (
        <section className="card" style={{ marginTop: 18 }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            <h2>Biography</h2>
          </div>
          <p className="page-description" style={{ margin: 0 }}>
            {artistBiography}
          </p>
          {linkedArtist ? (
            <Link className="btn ghost" href={`/artists/${linkedArtist.id}`} style={{ marginTop: 14 }}>
              View artist profile
            </Link>
          ) : null}
        </section>
      ) : null}

      <div className="section-title">
        <h2>Followers</h2>
      </div>
      {followerUsers.length ? (
        <div className="grid cols-3">
          {followerUsers.map((user) => (
            <UserLinkCard key={user.id} user={user} />
          ))}
        </div>
      ) : (
        <div className="card">
          <p className="muted">No users follow this profile yet.</p>
        </div>
      )}

      <div className="section-title">
        <h2>Following users</h2>
      </div>
      {followingUsers.length ? (
        <div className="grid cols-3">
          {followingUsers.map((user) => (
            <UserLinkCard key={user.id} user={user} />
          ))}
        </div>
      ) : (
        <div className="card">
          <p className="muted">No followed users yet.</p>
        </div>
      )}

      <div className="section-title">
        <h2>Following artists</h2>
      </div>
      {followedArtists.length ? (
        <div className="grid cols-3">
          {followedArtists.map((artist) =>
            artist ? (
              <Link
                key={artist.id}
                className="card compact-user-link"
                href={`/artists/${artist.id}`}
              >
                <img src={artist.avatarUrl} alt={artist.name} />
                <div>
                  <strong>{artist.name}</strong>
                  <p className="muted">Artist profile</p>
                </div>
              </Link>
            ) : null,
          )}
        </div>
      ) : (
        <div className="card">
          <p className="muted">No followed artists yet.</p>
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <Link className="btn ghost" href="/users">
          Back to users
        </Link>
      </div>
    </AppShell>
  );
}

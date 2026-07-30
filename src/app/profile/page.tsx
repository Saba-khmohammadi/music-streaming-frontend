"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useState } from "react";
import AppShell from "@/components/AppShell";
import Modal from "@/components/Modal";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { canUploadProfileImage, dailyStreamLimit, subscriptionLabels } from "@/lib/rules";
import { formatNumber } from "@/lib/format";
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
    <Link className="card compact-user-link" href={`/users/${user.id}`}>
      <img src={user.avatarUrl} alt={user.displayName} />
      <div>
        <strong>{user.displayName}</strong>
        <p className="muted">@{user.username}</p>
      </div>
    </Link>
  );
}

export default function ProfilePage() {
  const { currentUser, updateCurrentUser, users, artists } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState("");
  const [saveError, setSaveError] = useState("");

  if (!currentUser)
    return (
      <AppShell>
        <div />
      </AppShell>
    );

  const today = getTodayKey();
  const displayedDailyStreams =
    currentUser.dailyStreamsDate && currentUser.dailyStreamsDate !== today
      ? 0
      : currentUser.dailyStreams;
  const streamLimit = dailyStreamLimit(currentUser.subscription);
  const streamLimitLabel = Number.isFinite(streamLimit)
    ? ` / ${formatNumber(streamLimit)}`
    : "";
  const followingUsers = (currentUser.followedUserIds ?? [])
    .map((id) => users.find((item) => item.id === id))
    .filter(Boolean) as User[];
  const followerUsers = users.filter((user) =>
    (user.followedUserIds ?? []).includes(currentUser.id),
  );

  const profileImageAllowed =
    currentUser.role === "artist"
      ? true
      : canUploadProfileImage(currentUser.subscription);
  const linkedArtist = currentUser.artistId
    ? artists.find((artist) => artist.id === currentUser.artistId)
    : null;

  const handleAvatarFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setAvatarError("");
    setAvatarPreview("");
    setAvatarFile(null);
    if (!file) return;

    if (!profileImageAllowed) {
      event.target.value = "";
      setAvatarError(
        "Base users cannot change their profile image. Upgrade to Silver or Gold first.",
      );
      return;
    }

    if (!file.type.startsWith("image/")) {
      event.target.value = "";
      setAvatarError("Please choose a valid image file.");
      return;
    }

    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = () => setAvatarPreview(String(reader.result));
    reader.onerror = () =>
      setAvatarError("The selected image could not be read.");
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError("");
    const form = new FormData(event.currentTarget);
    try {
      await updateCurrentUser({
        displayName: String(form.get("displayName")),
        birthDate: String(form.get("birthDate")) || null,
        gender: String(form.get("gender")),
        avatar: avatarFile,
      });
      setAvatarPreview("");
      setAvatarFile(null);
      setEditOpen(false);
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Could not update profile.");
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="User Profile"
        description="Personal information, followers, following, profile image, subscription type, and listening stats are shown here."
      />
      <section className="card profile-hero">
        <img src={currentUser.avatarUrl} alt={currentUser.displayName} />
        <div>
          <h2>{currentUser.displayName}</h2>
          <p className="muted">@{currentUser.username}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {currentUser.role !== "artist" && (
              <span className="badge">
                Subscription: {subscriptionLabels[currentUser.subscription]}
              </span>
            )}
            <span className="badge">Role: {currentUser.role}</span>
            {currentUser.role === "artist" ? (
              currentUser.verifiedArtist ? (
                <span className="badge success">Verified artist</span>
              ) : currentUser.artistStatus === "rejected" ? (
                <span className="badge danger">Artist verification rejected</span>
              ) : (
                <span className="badge warning">Awaiting admin/support verification</span>
              )
            ) : null}
          </div>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <button className="btn primary" onClick={() => setEditOpen(true)}>
            Edit profile
          </button>
          <Link className="btn ghost" href="/users">
            Find users
          </Link>
        </div>
      </section>

      {linkedArtist ? (
        <section className="card" style={{ marginTop: 18 }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            <h2>Artist biography</h2>
            <Link className="btn-ghost-small" href={`/artists/${linkedArtist.id}`}>
              View artist profile
            </Link>
          </div>
          <p className="page-description" style={{ margin: 0 }}>{linkedArtist.bio}</p>
        </section>
      ) : null}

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
          <strong>{currentUser.birthDate || "—"}</strong>
          <span className="muted">Birth date</span>
        </div>
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <div className="section-title" style={{ marginTop: 0 }}>
          <h2>Following users</h2>
          <Link className="btn-ghost-small" href="/users">
            Browse users
          </Link>
        </div>
        {followingUsers.length ? (
          <div className="grid cols-3">
            {followingUsers.map((user) => (
              <UserLinkCard key={user.id} user={user} />
            ))}
          </div>
        ) : (
          <p className="muted">You are not following any users yet.</p>
        )}
      </section>

      <section className="card" style={{ marginTop: 18 }}>
        <div className="section-title" style={{ marginTop: 0 }}>
          <h2>Followers</h2>
        </div>
        {followerUsers.length ? (
          <div className="grid cols-3">
            {followerUsers.map((user) => (
              <UserLinkCard key={user.id} user={user} />
            ))}
          </div>
        ) : (
          <p className="muted">No users follow you yet.</p>
        )}
      </section>

      {currentUser.role !== "artist" && !profileImageAllowed ? (
        <div className="card" style={{ marginTop: 18 }}>
          <span className="badge warning">Base subscription limit</span>
          <p className="muted">
            Base users cannot change their profile image and can play up to 60
            streams per day. After reaching 60 daily streams, playback is blocked
            until the next day or until the account is upgraded to Silver or Gold.
          </p>
        </div>
      ) : null}

      {editOpen ? (
        <Modal
          title="Edit profile"
          onClose={() => {
            setEditOpen(false);
            setAvatarPreview("");
            setAvatarError("");
            setAvatarFile(null);
          }}
        >
          <form className="form" onSubmit={handleSubmit}>
            <div className="form-row">
              <label className="label">Display name</label>
              <input
                className="input"
                name="displayName"
                defaultValue={currentUser.displayName}
                required
              />
            </div>
            <div className="form-grid">
              <div className="form-row">
                <label className="label">Birth date</label>
                <input
                  className="input"
                  name="birthDate"
                  type="date"
                  defaultValue={currentUser.birthDate ?? ""}
                />
              </div>
              <div className="form-row">
                <label className="label">Gender</label>
                <input
                  className="input"
                  name="gender"
                  defaultValue={currentUser.gender}
                />
              </div>
            </div>
            <div className="form-row">
              <label className="label">
                Choose profile image from computer
              </label>
              <input
                className="input"
                name="avatarFile"
                type="file"
                accept="image/*"
                onChange={handleAvatarFile}
              />
              {currentUser.role !== "artist" && (
                <small className="muted">
                  Only Silver and Gold users can save a selected profile image.
                </small>
              )}{" "}
              {avatarError ? (
                <span className="badge danger">{avatarError}</span>
              ) : null}
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Selected profile preview"
                  className="avatar-preview"
                />
              ) : null}
            </div>
            {saveError ? <span className="badge danger">{saveError}</span> : null}
            <button className="btn primary">Save changes</button>
          </form>
        </Modal>
      ) : null}
    </AppShell>
  );
}

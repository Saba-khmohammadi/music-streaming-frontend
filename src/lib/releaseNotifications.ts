// src/lib/releaseNotifications.ts

import { isEarlyAccessActive } from "@/lib/earlyAccess";
import { canReceiveNotification, registerNotification } from "@/lib/notifications";
import { getCollection, newId, setCollection } from "@/lib/storage";
import type { AppNotification, Artist, Track, User } from "@/types/domain";

const PUBLIC_RELEASE_TITLE = "🎵 New Release";

const notificationKey = (userId: string | undefined, link: string | undefined) => `${userId ?? ""}-${link ?? ""}`;

const isPublicReleaseTarget = (track: Track, now: number) => {
  // Only tracks that passed through Early Access should create this delayed public notification.
  // This prevents old seed/mock public tracks from creating notifications on every app load.
  if (!track.earlyAccessStartedAt) return false;
  return !isEarlyAccessActive(track, now);
};

export const processReleaseNotifications = (now = Date.now()) => {
  const users = getCollection("users") as User[];
  const artists = getCollection("artists") as Artist[];
  const notifications = getCollection("notifications") as AppNotification[];
  const tracks = getCollection("tracks") as Track[];

  const existingKeys = new Set(
    notifications
      .filter((notification) => notification.title === PUBLIC_RELEASE_TITLE)
      .map((notification) => notificationKey(notification.userId, notification.link)),
  );

  const newNotifications: AppNotification[] = [];
  let tracksChanged = false;

  const nextTracks = tracks.map((track) => {
    if (!isPublicReleaseTarget(track, now)) return track;

    const alreadyNotified = new Set(track.releaseNotifiedUserIds ?? []);

    const publicFollowers = users.filter(
      (user) =>
        user.role === "listener" &&
        (user.subscription === "base" || user.subscription === "silver") &&
        Array.isArray(user.followedArtistIds) &&
        user.followedArtistIds.includes(track.artistId),
    );

    let hasTrackUpdate = false;
    const artist = artists.find((item) => item.id === track.artistId);

    publicFollowers.forEach((user) => {
      if (alreadyNotified.has(user.id)) return;

      const key = notificationKey(user.id, `/tracks/${track.id}`);

      // If the notification already exists, still persist the user id on the track
      // so the same user is not checked again on every interval.
      if (existingKeys.has(key)) {
        alreadyNotified.add(user.id);
        hasTrackUpdate = true;
        return;
      }

      if (!canReceiveNotification(user)) return;

      const details = [
        artist?.name ? `Artist: ${artist.name}` : null,
        track.genre ? `Genre: ${track.genre}` : null,
      ].filter(Boolean);

      existingKeys.add(key);
      alreadyNotified.add(user.id);
      registerNotification(user.id);
      hasTrackUpdate = true;

      newNotifications.push({
        id: newId("notification"),
        role: "listener",
        userId: user.id,
        title: PUBLIC_RELEASE_TITLE,
        message: `"${track.title}" is now available.${details.length ? ` ${details.join(" | ")}` : ""}`,
        link: `/tracks/${track.id}`,
        isRead: false,
        createdAt: new Date(now).toISOString(),
      });
    });

    const shouldFinalizeTrack = track.isEarlyAccess || !track.releaseNotified || hasTrackUpdate;

    if (!shouldFinalizeTrack) return track;

    tracksChanged = true;

    return {
      ...track,
      isEarlyAccess: false,
      releaseNotified: publicFollowers.length === 0 || publicFollowers.every((user) => alreadyNotified.has(user.id)),
      releaseNotifiedUserIds: Array.from(alreadyNotified),
    };
  });

  if (tracksChanged) {
    setCollection("tracks", nextTracks);
  }

  if (newNotifications.length > 0) {
    setCollection("notifications", [...notifications, ...newNotifications]);
  }

  return {
    tracks: nextTracks,
    notificationsCreated: newNotifications.length,
  };
};

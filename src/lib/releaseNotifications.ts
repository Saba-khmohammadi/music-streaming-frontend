
import { getCollection, setCollection, newId } from "@/lib/storage";

import { canReceiveNotification } from "@/lib/notifications";

import type { Track, User, AppNotification } from "@/types/domain";

export const processReleaseNotifications = (
  publicTracks: Track[]
) => {
  const users = getCollection("users") as User[];
  const notifications = getCollection("notifications") as AppNotification[];
  const tracks = getCollection("tracks") as Track[];

  const existingKeys = new Set(
    notifications
      .filter(n => n.title === "🎵 New Release")
      .map(n => `${n.userId}-${n.link}`)
  );

  const newNotifications: AppNotification[] = [];
  let tracksChanged = false;

  const nextTracks = tracks.map(track => {
    const isPublic = publicTracks.some(t => t.id === track.id);

    if (!isPublic) return track;

    // قبلاً پردازش شده
    if (track.releaseNotified) return track;

    const followers = users.filter(
      user =>
        user.subscription !== "gold" &&
        user.followedArtistIds?.includes(track.artistId)
    );

    followers.forEach(user => {
      // ✅ بررسی محدودیت روزانه قبل از ساخت نوتیف
      if (!canReceiveNotification(user)) {
        return;
      }

      const key = `${user.id}-/tracks/${track.id}`;

      if (existingKeys.has(key)) return;

      existingKeys.add(key);

      newNotifications.push({
        id: newId("notification"),
        role: "listener",
        userId: user.id,
        title: "🎵 New Release",
        message: `"${track.title}" is now available.`,
        link: `/tracks/${track.id}`,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    });

    tracksChanged = true;

    return {
      ...track,
      releaseNotified: true
    };
  });

  if (tracksChanged) {
    setCollection("tracks", nextTracks);
  }

  if (newNotifications.length > 0) {
    setCollection("notifications", [
      ...notifications,
      ...newNotifications
    ]);
  }
};
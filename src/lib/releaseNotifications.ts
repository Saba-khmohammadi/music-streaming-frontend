// src/lib/releaseNotifications.ts

import { getCollection, setCollection, newId } from "@/lib/storage"; // ✅ این خط رو اضافه کن
import { isEarlyAccessActive } from "@/lib/earlyAccess";
import { canReceiveNotification, registerNotification } from "@/lib/notifications";
import type { Track, User, AppNotification } from "@/types/domain";

export const processReleaseNotifications = () => {
  const users = getCollection("users") as User[];
  const notifications = getCollection("notifications") as AppNotification[];
  const tracks = getCollection("tracks") as Track[];

  // کلیدهای موجود برای جلوگیری از duplicate
  const existingKeys = new Set(
    notifications
      .filter(n => n.title === "🎵 New Release")
      .map(n => `${n.userId}-${n.link}`)
  );

  const newNotifications: AppNotification[] = [];
  let tracksChanged = false;

  const nextTracks = tracks.map(track => {
    // بررسی کنید که آیا ترک عمومی شده
    const isPublic = !isEarlyAccessActive(track);

    // اگر Early Access فعاله، هنوز وقت انتشار عمومی نرسیده
    if (!isPublic) return track;

    // ✅ لیست کاربرانی که قبلاً نوتیف گرفتن
    const alreadyNotified = new Set(track.releaseNotifiedUserIds ?? []);

    // ✅ همه کاربرانی که هنرمند رو فالو دارن
    const followers = users.filter(user =>
      Array.isArray(user.followedArtistIds) &&
      user.followedArtistIds.includes(track.artistId)
    );

    let hasNewNotifications = false;

    followers.forEach(user => {
      // اگر کاربر قبلاً نوتیف گرفته، رد کن
      if (alreadyNotified.has(user.id)) return;

      // بررسی محدودیت روزانه
      if (!canReceiveNotification(user)) return;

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

      alreadyNotified.add(user.id);
      registerNotification(user.id);
      hasNewNotifications = true;
    });

    // اگر نوتیف جدیدی ارسال شده، track رو آپدیت کن
    if (hasNewNotifications) {
      tracksChanged = true;
      return {
        ...track,
        releaseNotified: true,
        releaseNotifiedUserIds: Array.from(alreadyNotified)
      };
    }

    // اگر track قبلاً منتشر شده و همه کاربران نوتیف گرفتن، برگردون
    if (track.releaseNotified) {
      return track;
    }

    // اگر track منتشر شده ولی هیچ فالوئری نداشت، باز هم mark کن که منتشر شده
    if (isPublic && followers.length === 0) {
      tracksChanged = true;
      return {
        ...track,
        releaseNotified: true,
        releaseNotifiedUserIds: []
      };
    }

    return track;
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
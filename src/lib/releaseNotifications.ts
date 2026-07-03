// src/lib/releaseNotifications.ts

import { getCollection, setCollection, newId } from "@/lib/storage";
import type { Track, User, AppNotification } from "@/types/domain";

export const processReleaseNotifications = () => {
  const tracks = getCollection("tracks") as Track[];
  const users = getCollection("users") as User[];
  const notifications = getCollection("notifications") as AppNotification[];

  const now = Date.now();

  let updated = false;
  const newNotifs: AppNotification[] = [];

  const nextTracks = tracks.map(track => {
    // ❌ حذف شد: if (track.releaseNotified) return track;

    // زمان انتشار را محاسبه کن
    const releaseTime = new Date(track.releaseDateTime || track.releaseDate).getTime();
    
    // اگر زمان انتشار نرسیده، رد کن
    if (now < releaseTime) return track;

    // پیدا کردن فالوئرهای Base و Silver
    const followers = users.filter(user =>
      user.followedArtistIds?.includes(track.artistId) &&
      (user.subscription === "base" || user.subscription === "silver")
    );

    // ساخت Set برای deduplication - کاربرانی که قبلاً برای این ترک نوتیفیکیشن گرفته‌اند
    const followerIdsWithNotification = new Set(
      notifications
        .filter(
          n =>
            n.link === `/tracks/${track.id}` &&
            n.title === "🎵 New Release"
        )
        .map(n => n.userId)
        .filter((id): id is string => Boolean(id))
    );

    // فقط کاربرانی که قبلاً نوتیفیکیشن نگرفته‌اند
    const newFollowers = followers.filter(
      user => !followerIdsWithNotification.has(user.id)
    );

    // ساخت نوتیفیکیشن برای کاربران جدید
    newFollowers.forEach(user => {
      newNotifs.push({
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

    // ✅ فقط اگر نوتیف جدیدی ساخته شد، آپدیت کن
    if (newFollowers.length > 0) {
      updated = true;
    }

    // ❌ حذف شد: دیگر releaseNotified رو ست نمی‌کنیم
    // if (releaseTime <= now) {
    //   updated = true;
    //   return {
    //     ...track,
    //     releaseNotified: true
    //   };
    // }

    return track;
  });

  // ذخیره تغییرات
  if (updated) {
    setCollection("tracks", nextTracks);
    if (newNotifs.length > 0) {
      setCollection("notifications", [...notifications, ...newNotifs]);
    }
  }
};
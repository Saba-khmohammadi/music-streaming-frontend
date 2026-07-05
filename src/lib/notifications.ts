// src/lib/notifications.ts

import type { User } from "@/types/domain";

// نگهداری شمارنده روزانه در localStorage
const getTodayKey = () => {
  const d = new Date();
  return d.toISOString().split("T")[0];
};

type NotificationCounter = {
  date: string;
  count: number;
};

const PREFIX = "notif-counter:";

export const canReceiveNotification = (user: User): boolean => {
  const limit = user.preferences?.notificationLimit ?? 20;

  const raw = localStorage.getItem(PREFIX + user.id);
  const data: NotificationCounter | null = raw ? JSON.parse(raw) : null;

  const today = getTodayKey();

  if (!data || data.date !== today) {
    return true;
  }

  return data.count < limit;
};

export const registerNotification = (userId: string) => {
  const today = getTodayKey();

  const raw = localStorage.getItem(PREFIX + userId);
  const data: NotificationCounter | null = raw ? JSON.parse(raw) : null;

  const next: NotificationCounter =
    !data || data.date !== today
      ? { date: today, count: 1 }
      : { date: today, count: data.count + 1 };

  localStorage.setItem(PREFIX + userId, JSON.stringify(next));
};
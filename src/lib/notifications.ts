import { getCollection } from "@/lib/storage";
import type { AppNotification, User } from "@/types/domain";

export const canReceiveNotification = (user: User) => {
  const notifications = getCollection("notifications") as AppNotification[];

  const today = new Date().toISOString().slice(0, 10);

  const todayCount = notifications.filter(
    (n) =>
      n.userId === user.id &&
      n.createdAt.startsWith(today)
  ).length;

  return todayCount < user.preferences.notificationLimit;
};
import type { NotificationCategory } from "./types";

export const notificationKeys = {
  all: ["notifications"] as const,
  latest: () => [...notificationKeys.all, "latest"] as const,
  unreadCount: () => [...notificationKeys.all, "unread-count"] as const,
  page: (
    unread: boolean,
    category: NotificationCategory | null,
    page: number | null,
  ) =>
    [
      ...notificationKeys.all,
      "page",
      { unread, category, page: page ?? "all" },
    ] as const,
  settings: () => [...notificationKeys.all, "settings"] as const,
};

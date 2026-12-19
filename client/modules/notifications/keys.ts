export const notificationKeys = {
  all: ["notifications"] as const,
  latest: () => [...notificationKeys.all, "latest"] as const,
  unreadCount: () => [...notificationKeys.all, "unread-count"] as const,
};

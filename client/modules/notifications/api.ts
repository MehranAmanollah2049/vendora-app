import { api } from "~/lib/api-client";

import type {
  Notification,
  NotificationCategory,
  NotificationSettings,
} from "./types";

/** Newest first. */
export function listLatest(signal?: AbortSignal) {
  return api.get<Notification[]>("/notifications?limit=5", { signal });
}

export function countUnread(signal?: AbortSignal) {
  return api.get<{ count: number }>("/notifications/unread-count", { signal });
}

export function markRead(id: string) {
  return api.post<void>(`/notifications/${id}/read`);
}

export function markAllRead() {
  return api.post<void>("/notifications/read-all");
}

/** The panel's list, by page (PRD §7.3). */
export function listPage(
  {
    unread,
    category,
    page,
  }: { unread: boolean; category: NotificationCategory | null; page: number },
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ page: String(page) });
  if (unread) query.set("unread", "1");
  if (category) query.set("category", category);
  return api.list<Notification>(`/notifications?${query}`, { signal });
}

export function getSettings(signal?: AbortSignal) {
  return api.get<NotificationSettings>("/notifications/settings", { signal });
}

export function saveSettings(changes: Partial<NotificationSettings>) {
  return api.put<NotificationSettings>("/notifications/settings", changes);
}

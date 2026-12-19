import { api } from "~/lib/api-client";

import type { Notification } from "./types";

/** Newest first. */
export function listLatest(signal?: AbortSignal) {
  return api.get<Notification[]>("/notifications?limit=10", { signal });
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

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { withProgress } from "~/lib/progress";
import { readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import { countUnread, listLatest, markAllRead, markRead } from "./api";
import { notificationKeys } from "./keys";

/** The static page holds the bell for guests too (hidden, see `ByViewer`):
 * they must not ask. */
const enabled = () => readCookie("csrf_token") !== undefined;

/** The bell's latest 5. */
export function useLatestNotifications() {
  return useQuery({
    queryKey: notificationKeys.latest(),
    queryFn: ({ signal }) => listLatest(signal),
    enabled,
    meta: PERSONAL,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: async ({ signal }) => (await countUnread(signal)).count,
    enabled,
    meta: PERSONAL,
  });
}

/** Opening a notification reads it. A failure needs no message: it just
 * stays unread. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markRead,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  return useMutation({
    mutationFn: () => withProgress(markAllRead()),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
}

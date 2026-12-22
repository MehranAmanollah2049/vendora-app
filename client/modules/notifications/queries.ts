import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import {
  countUnread,
  getSettings,
  listLatest,
  listPage,
  markAllRead,
  markRead,
  saveSettings,
} from "./api";
import { notificationKeys } from "./keys";
import type { NotificationCategory, NotificationSettings } from "./types";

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
    mutationFn: () => markAllRead(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
}

/** The panel's list: one page on desktop (`page`), every page so far on
 * phones (`page` null, they load more on scroll). */
export function useNotificationPage(
  unread: boolean,
  category: NotificationCategory | null,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: notificationKeys.page(unread, category, page),
    queryFn: ({ pageParam, signal }) =>
      listPage({ unread, category, page: pageParam }, signal),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: () => on && enabled(),
    meta: PERSONAL,
  });
}

export function useNotificationSettings() {
  return useQuery({
    queryKey: notificationKeys.settings(),
    queryFn: ({ signal }) => getSettings(signal),
    enabled,
    meta: PERSONAL,
  });
}

/** One toggle, shown at once and put back if the server refuses. */
export function useSaveNotificationSetting() {
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  const key = notificationKeys.settings();
  return useMutation({
    mutationKey: key,
    mutationFn: (changes: Partial<NotificationSettings>) =>
      saveSettings(changes),
    onMutate: async (changes) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<NotificationSettings>(key);
      if (before) queryClient.setQueryData(key, { ...before, ...changes });
      return { before };
    },
    // A later toggle still on its way wins: its answer comes after.
    onSuccess: (settings) =>
      queryClient.isMutating({ mutationKey: key }) === 1 &&
      queryClient.setQueryData(key, settings),
    onError: (error, _changes, context) => {
      if (context?.before) queryClient.setQueryData(key, context.before);
      toast.error(errorText(error), { duration: TOAST_MS.error });
    },
  });
}

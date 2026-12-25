"use client";

import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { authKeys, useMe } from "~/modules/auth/queries";
import { useJoinPresence } from "~/modules/realtime/presence";
import { useChannel } from "~/modules/realtime/use-channel";
import { TOAST_MS } from "~/ui/sonner";

import { listLatest } from "../api";
import { signInMark } from "../sign-in-mark";
import { useNotificationText } from "../use-notification-text";

/** Listens on the signed-in person's channel (PRD §8.1) and shows each new
 * notification as a toast (§14.9); joins the account's presence channel so
 * its other devices see this one active. Draws nothing itself. */
export function LiveNotifications() {
  const t = useT("notifications");
  const textOf = useNotificationText();
  const router = useRouter();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  // Another device came online: a new sign-in joins Profile's list.
  useJoinPresence(me?.id, () =>
    queryClient.invalidateQueries({ queryKey: authKeys.sessions() }),
  );

  // The event only carries an id, so what it says comes from the API.
  const show = async (id: string) => {
    const news = (await listLatest()).find((n) => n.id === id);
    if (!news) return;
    const { title, body } = textOf(news);
    toast.info(title, {
      // One toast per notification, even if the event comes twice.
      id,
      description: body,
      icon: signInMark(news),
      duration: TOAST_MS.action,
      action: {
        label: t("view"),
        onClick: () => router.push("/account/notifications"),
      },
    });
  };

  useChannel(me ? `private-user-${me.id}` : null, (event, { id }) => {
    // Without the toast, the bell still shows there is something new.
    if (event === "notification.created" && id) show(id).catch(() => undefined);
  });
  return null;
}

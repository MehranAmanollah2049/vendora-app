"use client";

import { toast } from "sonner";

import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useMe } from "~/modules/auth/queries";
import { useChannel } from "~/modules/realtime/use-channel";
import { TOAST_MS } from "~/ui/sonner";

import { listLatest } from "../api";
import { signInMark } from "../sign-in-mark";
import { useNotificationText } from "../use-notification-text";

/** Listens on the signed-in person's channel (PRD §8.1) and shows each new
 * notification as a toast (§14.9). Draws nothing itself. */
export function LiveNotifications() {
  const t = useT("notifications");
  const textOf = useNotificationText();
  const router = useRouter();
  const { data: me } = useMe();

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

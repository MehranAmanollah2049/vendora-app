import { useT } from "~/i18n/use-t";

import type { Notification } from "./types";

/** A notification's title and line in the page's language. A type newer than
 * this page (an old tab after a deploy) only says there is news. */
export function useNotificationText() {
  const t = useT("notifications");
  return ({ type, params }: Pick<Notification, "type" | "params">) =>
    t.has(`types.${type}.title`)
      ? {
          title: t(`types.${type}.title`, params),
          body: t(`types.${type}.body`, params),
        }
      : { title: t("other"), body: undefined };
}

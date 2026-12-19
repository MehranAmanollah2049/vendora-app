import { GoogleIcon, TelegramIcon } from "~/components/brand-icons";

import type { Notification } from "./types";

/** The brand a sign-in came through; nothing for any other notification. */
export function signInMark({ params }: Pick<Notification, "params">) {
  if (params.method === "google") return <GoogleIcon />;
  if (params.method === "telegram") return <TelegramIcon />;
  return undefined;
}

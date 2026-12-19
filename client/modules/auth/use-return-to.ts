import { useSyncExternalStore } from "react";

import { safeReturnTo } from "./return-to";

const subscribe = () => () => undefined;

/** The page's own, checked `?returnTo`. Read after hydration, so the auth
 * pages stay static. */
export function useReturnTo(): string {
  return useSyncExternalStore(
    subscribe,
    () =>
      safeReturnTo(new URLSearchParams(window.location.search).get("returnTo")),
    () => "/",
  );
}

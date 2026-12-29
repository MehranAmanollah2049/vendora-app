import { useSyncExternalStore } from "react";

import { forgetCookies, readCookie } from "~/lib/api-client";

/** The place picked in "Deliver to", remembered on this device: a guest's
 * city id, and a signed-in person's address id. */
type PlaceCookie = "deliver_city" | "deliver_address";

const YEAR_SECONDS = 365 * 24 * 60 * 60;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `undefined`: nothing picked. `null` on the server and while hydrating:
 * unknown. */
export function useChosenPlace(cookie: PlaceCookie): string | null | undefined {
  return useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => readCookie(cookie),
    () => null,
  );
}

export function choosePlace(cookie: PlaceCookie, id: string) {
  document.cookie = `${cookie}=${encodeURIComponent(id)}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
  forgetCookies();
  listeners.forEach((listener) => listener());
}

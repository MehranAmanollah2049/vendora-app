"use client";

import { useSyncExternalStore } from "react";

const subscribe = (onTick: () => void) => {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
};
const now = () => Math.floor(Date.now() / 1000);

/** The time in whole seconds, every second, for countdowns. `null` in the
 * static HTML and while hydrating: the server's clock isn't the visitor's. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, now, () => null);
}

/** Something that depends on the time, for a component that should render only
 * when it changes, not every second. `before` is its value while hydrating. */
export function useAtNow<T extends string | boolean>(
  read: (now: number) => T,
  before: T,
): T {
  return useSyncExternalStore(
    subscribe,
    () => read(now()),
    () => before,
  );
}

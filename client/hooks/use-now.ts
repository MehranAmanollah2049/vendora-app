"use client";

import { useSyncExternalStore } from "react";

import { afterSlideStarts } from "~/lib/page-slide";

const subscribe = (onTick: () => void) => {
  const timer = setInterval(() => afterSlideStarts(onTick), 1000);
  return () => clearInterval(timer);
};
let last = 0;
/** Held while a full-screen layer (the story viewer) covers the page: hidden
 * countdowns don't re-render, or lay out the page, under its animations. */
const now = () => {
  if (!last || !document.documentElement.hasAttribute("data-covered")) {
    last = Math.floor(Date.now() / 1000);
  }
  return last;
};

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

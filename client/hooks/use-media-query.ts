"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether `query` (a CSS media query) matches now; re-renders when that
 * changes. On the server and while hydrating it is `null` (unknown): render
 * both layouts then, and let CSS show the right one, so a phone's first
 * paint is already the phone layout.
 */
export function useMediaQuery(query: string): boolean | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => null,
  );
}

/** Phones: narrower than Tailwind's `sm` (640px). */
export const PHONE_QUERY = "(max-width: 639.98px)";

"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/** `false` in the static HTML and until React runs: a button can't react to a
 * click yet, so it is shown disabled (owner, 2026-12-19). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

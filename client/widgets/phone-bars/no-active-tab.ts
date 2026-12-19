"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";

// The tab bar lives in the layout, so a page can only tell it from outside.
const listeners = new Set<() => void>();
let pages = 0;

function change(by: number) {
  pages += by;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** While the calling page is shown, no tab is active (PRD §12.15). */
export function useNoActiveTab() {
  useLayoutEffect(() => {
    change(1);
    return () => change(-1);
  }, []);
}

export function useTabsInactive(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => pages > 0,
    () => false,
  );
}

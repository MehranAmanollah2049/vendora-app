import { useSyncExternalStore } from "react";

const KEY = "recent_searches";
const KEPT = 8;
const listeners = new Set<() => void>();
/** In memory too: storage can be blocked or full. */
let memory: string | null | undefined;

function read(): string | null {
  if (memory === undefined) {
    try {
      memory = localStorage.getItem(KEY);
    } catch {
      memory = null;
    }
  }
  return memory;
}

function parse(text: string | null): string[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list)
      ? list.filter((q) => typeof q === "string").slice(0, KEPT)
      : [];
  } catch {
    return [];
  }
}

function write(list: string[]) {
  memory = JSON.stringify(list.slice(0, KEPT));
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // This page still remembers them.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  // Another tab changed them.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    memory = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** What was searched on this device, the last first (PRD §4.18). */
export function useRecentSearches(): string[] {
  return parse(useSyncExternalStore(subscribe, read, () => null));
}

const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();

export function addRecentSearch(q: string) {
  const isSame = same(q);
  write([q, ...parse(read()).filter((other) => !isSame(other))]);
}

export function removeRecentSearch(q: string) {
  write(parse(read()).filter((other) => other !== q));
}

import { localStore } from "~/lib/local-store";

const KEY = "recent_searches";
const KEPT = 8;
const store = localStore(KEY);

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

const write = (list: string[]) =>
  store.write(JSON.stringify(list.slice(0, KEPT)));

/** What was searched on this device, the last first (PRD §4.18). */
export function useRecentSearches(): string[] {
  return parse(store.useValue((text) => text));
}

const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();

export function addRecentSearch(q: string) {
  const isSame = same(q);
  write([q, ...parse(store.read()).filter((other) => !isSame(other))]);
}

export function removeRecentSearch(q: string) {
  write(parse(store.read()).filter((other) => other !== q));
}

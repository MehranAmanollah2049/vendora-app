import { useSyncExternalStore } from "react";

import { useMediaQuery } from "~/hooks/use-media-query";
import { localStore } from "~/lib/local-store";

import type { ProductCardData } from "./types";

// What is picked to compare (PRD §4.21, §12.12), on this device: products of
// one leaf category.

export type CompareItem = Pick<ProductCardData, "id" | "title" | "image">;
export type CompareCategory = { slug: string; name: string };
export type Tray = {
  category: CompareCategory | null;
  items: CompareItem[];
};
const EMPTY: Tray = { category: null, items: [] };

/** Columns that stay readable: 4, on phones 3, on narrow ones 2. */
const PHONE = "(max-width: 767.98px)";
const NARROW_PHONE = "(max-width: 359.98px)";
const limitOf = (phone: boolean, narrow: boolean) =>
  narrow ? 2 : phone ? 3 : 4;
export const useCompareLimit = () =>
  limitOf(useMediaQuery(PHONE) === true, useMediaQuery(NARROW_PHONE) === true);
const limitNow = () =>
  limitOf(matchMedia(PHONE).matches, matchMedia(NARROW_PHONE).matches);

const store = localStore("compare");

function parse(text: string | null): Tray {
  try {
    const tray = JSON.parse(text ?? "") as Tray | null;
    return tray?.category && Array.isArray(tray.items) ? tray : EMPTY;
  } catch {
    return EMPTY;
  }
}

export const setTray = (tray: Tray) => store.write(JSON.stringify(tray));
export const clearTray = () => setTray(EMPTY);
export const useTray = () => parse(store.useValue((text) => text));

export function removeFromTray(id: string) {
  const { category, items } = parse(store.read());
  const left = items.filter((item) => item.id !== id);
  setTray(left.length > 0 ? { category, items: left } : EMPTY);
}

/** Of a product: picked, free to pick, or no room left for it. */
export const usePick = (id: string, category: string) =>
  store.useValue((text) => {
    const tray = parse(text);
    if (tray.items.some((item) => item.id === id)) return "on";
    return tray.category?.slug === category && tray.items.length >= limitNow()
      ? "full"
      : "off";
  });

/** Picks or drops a product. Another category's waits for an answer to
 * "Start over?" (the tray asks). */
export function togglePick(item: CompareItem, category: CompareCategory) {
  const tray = parse(store.read());
  // Only what the tray shows is kept.
  const { id, title, image } = item;
  const picked = { id, title, image };
  if (tray.items.some((other) => other.id === id)) removeFromTray(id);
  else if (tray.category && tray.category.slug !== category.slug) {
    ask({ category, items: [picked] });
  } else if (tray.items.length < limitNow()) {
    setTray({ category, items: [...tray.items, picked] });
  }
}

// The new tray that waits for that answer.
let asked: Tray | null = null;
const askListeners = new Set<() => void>();
export function ask(tray: Tray | null) {
  asked = tray;
  askListeners.forEach((listener) => listener());
}
export const useAsked = () =>
  useSyncExternalStore(
    (listener) => {
      askListeners.add(listener);
      return () => void askListeners.delete(listener);
    },
    () => asked,
    () => null,
  );

import { localStore } from "~/lib/local-store";

import type { GuestItem } from "./types";

// A guest's cart lives on this device until they sign in (PRD §4.8).

export const MAX_QTY = 10;
export const MAX_LINES = 50;

export const guestStore = localStore("cart");

const isItem = (item: Partial<GuestItem> | null): item is GuestItem =>
  /^[0-9a-f]{24}$/.test(item?.offerId ?? "") &&
  Number.isInteger(item?.qty) &&
  item!.qty! >= 1 &&
  item!.qty! <= MAX_QTY &&
  Number.isInteger(item?.price) &&
  item!.price! >= 0;

/** Only what the server accepts: anything can be in localStorage. */
export function guestItems(): GuestItem[] {
  try {
    const items = JSON.parse(guestStore.read() ?? "[]") as GuestItem[];
    return Array.isArray(items) ? items.filter(isItem).slice(0, MAX_LINES) : [];
  } catch {
    return [];
  }
}

export const setGuestItems = (items: GuestItem[]) =>
  guestStore.write(JSON.stringify(items));

/** `items` with more of an offer, as the server does it. */
export function withMore(items: GuestItem[], more: GuestItem): GuestItem[] {
  const at = items.findIndex((i) => i.offerId === more.offerId);
  const qty = Math.min((items[at]?.qty ?? 0) + more.qty, MAX_QTY);
  return at === -1
    ? [...items, { ...more, qty }]
    : items.with(at, { ...more, qty });
}

import { linesOf } from "./queries";
import type { Cart, CartLine } from "./types";

/** What happened to a line since the buyer last saw it. */
export type CartChange = {
  /** As they saw it. */
  line: CartLine;
  /** Its new price, if it has one. */
  price?: number;
  /** Fewer are left: how many they get. */
  qty?: number;
  gone: boolean;
};

/** What the shop changed in the lines of an order; not what the buyer did
 * themselves, in another tab. */
export function changesOf(before: Cart, after: Cart): CartChange[] {
  const now = new Map(linesOf(after).map((l) => [l.offerId, l]));
  return linesOf(before).flatMap((line): CartChange[] => {
    if (line.stock === 0) return [];
    const next = now.get(line.offerId);
    if (!next || next.stock === 0) return [{ line, gone: true }];
    const price = next.price === line.price ? undefined : next.price;
    const qty = next.lowered && next.qty < line.qty ? next.qty : undefined;
    if (price === undefined && qty === undefined) return [];
    return [{ line, price, qty, gone: false }];
  });
}

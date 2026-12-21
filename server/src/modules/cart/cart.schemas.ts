import { z } from "zod";

import { MAX_LINES, MAX_QTY } from "./cart.limits.js";

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");
const qty = z.number().int().min(1).max(MAX_QTY);

export const addItemBody = z.strictObject({ offerId: id, qty });
export type AddItemBody = z.infer<typeof addItemBody>;

export const qtyBody = z.strictObject({ qty });
export type QtyBody = z.infer<typeof qtyBody>;

export const offerParams = z.strictObject({ offerId: id });
export type OfferParams = z.infer<typeof offerParams>;

/** A guest's cart. `price`: when it was added, only used to show a change. */
export const guestCartBody = z.strictObject({
  items: z
    .array(z.strictObject({ offerId: id, qty, price: z.number().int().min(0) }))
    .max(MAX_LINES),
});
export type GuestCartBody = z.infer<typeof guestCartBody>;

import { z } from "zod";

import { MAX_LINES } from "../cart/cart.limits.js";
import { guestCartBody } from "../cart/cart.schemas.js";

export const checkoutBody = z.strictObject({
  addressId: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
  // The wallet joins with its ledger (7D).
  paymentMethod: z.enum(["gateway"]),
  /** The lines the buyer saw and what they came to: they never pay anything
   * else without seeing it first. */
  items: guestCartBody.shape.items.min(1).max(MAX_LINES),
  total: z.number().int().min(0),
});
export type CheckoutBody = z.infer<typeof checkoutBody>;

export const checkoutKey = z.uuid().toLowerCase();

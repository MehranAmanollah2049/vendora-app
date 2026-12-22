import { z } from "zod";

import { MAX_LINES } from "../cart/cart.limits.js";
import { guestCartBody } from "../cart/cart.schemas.js";
import { discountCode } from "../discounts/discount.schemas.js";

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const checkoutBody = z.strictObject({
  addressId: id,
  paymentMethod: z.enum(["wallet", "gateway"]),
  discountCode: discountCode.optional(),
  /** The lines the buyer saw and what they came to: they never pay anything
   * else without seeing it first. */
  items: guestCartBody.shape.items.min(1).max(MAX_LINES),
  total: z.number().int().min(0),
});
export type CheckoutBody = z.infer<typeof checkoutBody>;

export const checkoutKey = z.uuid().toLowerCase();

export const orderParams = z.strictObject({ id });
export type OrderParams = z.infer<typeof orderParams>;

export const ORDER_TABS = [
  "active",
  "unpaid",
  "delivered",
  "cancelled",
] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

export const myOrdersQuery = z.strictObject({
  tab: z.enum(ORDER_TABS).default("active"),
  /** Part of an order number; anything else typed is dropped. */
  q: z
    .string()
    .max(40)
    .transform((q) => q.replace(/[^0-9a-z-]/gi, ""))
    .optional(),
  page: z
    .string()
    .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
    .default("1")
    .transform(Number),
});
export type MyOrdersQuery = z.infer<typeof myOrdersQuery>;

/** Why the buyer cancels a shipment: the choices of its dialog. */
export const CANCEL_REASONS = [
  "changed_mind",
  "better_price",
  "by_mistake",
  "too_slow",
  "other",
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export const cancelShipmentBody = z.strictObject({
  reason: z.enum(CANCEL_REASONS),
});
export type CancelShipmentBody = z.infer<typeof cancelShipmentBody>;

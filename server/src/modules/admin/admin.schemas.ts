import { z } from "zod";

import { SHIPMENT_STATUSES } from "../orders/shipment.model.js";
import { newProductBody } from "../seller/seller.schemas.js";
import {
  ADMIN_PRODUCT_TABS,
  MODERATION_TABS,
  MODERATION_TYPES,
  SUGGESTION_TABS,
} from "./admin.types.js";

const page = z
  .string()
  .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
  .default("1")
  .transform(Number);
const q = z.string().trim().max(100).optional();

/** The payment pill an order shows (PRD §12.8). */
export const ORDER_PAYMENTS = [
  "paid",
  "pending",
  "expired",
  "refunded",
] as const;

export const adminOrdersQuery = z.strictObject({
  q,
  status: z.enum(ORDER_PAYMENTS).optional(),
  page,
});
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuery>;

export const adminShipmentsQuery = z.strictObject({
  q,
  store: z
    .string()
    .regex(/^[0-9a-f]{24}$/i, "Must be an id")
    .optional(),
  status: z.enum(SHIPMENT_STATUSES).optional(),
  page,
});
export type AdminShipmentsQuery = z.infer<typeof adminShipmentsQuery>;

export const orderParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});

export const adminProductsQuery = z.strictObject({
  status: z.enum(ADMIN_PRODUCT_TABS).default("pending"),
  q,
  /** A store's id, or `admin` for admins' own products. */
  store: z
    .string()
    .regex(/^([0-9a-f]{24}|admin)$/i, "Must be a store id")
    .optional(),
  page,
});
export type AdminProductsQuery = z.infer<typeof adminProductsQuery>;

/** Why a submission is rejected: the seller reads it (PRD §12.7). */
export const rejectBody = z.strictObject({
  reason: z
    .string()
    .trim()
    .min(10, "Use at least 10 characters")
    .max(300, "Use at most 300 characters"),
});
export type RejectInput = z.infer<typeof rejectBody>;

export const mergeBody = z.strictObject({
  intoId: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type MergeInput = z.infer<typeof mergeBody>;

export const colorParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
  value: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Must be a color"),
});

/** `PATCH /admin/products/:id`: the product's own fields (PRD §4.1); the
 * category and the variants stay. */
export const productEditBody = newProductBody.pick({
  brand: true,
  title: true,
  description: true,
  images: true,
  specs: true,
});
export type ProductEditInput = z.infer<typeof productEditBody>;

export const adminSuggestionsQuery = z.strictObject({
  status: z.enum(SUGGESTION_TABS).default("pending"),
  page,
});
export type AdminSuggestionsQuery = z.infer<typeof adminSuggestionsQuery>;

export const moderationParams = z.strictObject({
  type: z.enum(MODERATION_TYPES),
});
export const moderationPostParams = moderationParams.extend({
  id: orderParams.shape.id,
});
export const moderationQuery = z.strictObject({
  status: z.enum(MODERATION_TABS).default("pending"),
  q,
  page,
});
export type ModerationQuery = z.infer<typeof moderationQuery>;

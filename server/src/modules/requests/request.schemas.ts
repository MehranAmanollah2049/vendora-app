import { z } from "zod";

import { COUNTRIES } from "../geo/countries.js";
import { BUSINESS_TYPES } from "../stores/store.model.js";

const text = (max: number) => z.string().trim().min(1).max(max);

// shortcut: no logo yet; it joins with `POST /uploads/images` (8L).
export const sellerPayload = z.strictObject({
  storeName: z.string().trim().min(2).max(60),
  description: text(1000),
  businessType: z.enum(BUSINESS_TYPES),
  contact: z.strictObject({
    email: z.email().max(254),
    phone: z
      .string()
      .regex(/^\+[1-9]\d{6,14}$/, "Must be a phone number with country code"),
  }),
  address: z.strictObject({
    country: z.enum(COUNTRIES, "Must be a country code"),
    city: text(80),
    line1: text(200),
  }),
});
export type SellerPayloadBody = z.infer<typeof sellerPayload>;

/** PRD §7.3, `POST /requests`. */
export const requestBody = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("seller"), payload: sellerPayload }),
  z.strictObject({
    type: z.literal("admin"),
    payload: z.strictObject({}).default({}),
  }),
  z.strictObject({
    type: z.literal("close_store"),
    payload: z.strictObject({}).default({}),
  }),
]);
export type RequestBody = z.infer<typeof requestBody>;

export const requestParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type RequestParams = z.infer<typeof requestParams>;

import { z } from "zod";

const page = z
  .string()
  .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
  .default("1")
  .transform(Number);
const q = z.string().trim().max(100).optional();

export const adminOrdersQuery = z.strictObject({ q, page });
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuery>;

export const adminShipmentsQuery = z.strictObject({
  q,
  store: z
    .string()
    .regex(/^[0-9a-f]{24}$/i, "Must be an id")
    .optional(),
  page,
});
export type AdminShipmentsQuery = z.infer<typeof adminShipmentsQuery>;

export const orderParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});

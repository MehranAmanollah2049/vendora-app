import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const productParams = z.strictObject({ id });
export type ProductParams = z.infer<typeof productParams>;

export const priceHistoryQuery = z.strictObject({
  variantId: id,
  days: z.enum(["30", "90", "180"]).default("90").transform(Number),
});
export type PriceHistoryQuery = z.infer<typeof priceHistoryQuery>;

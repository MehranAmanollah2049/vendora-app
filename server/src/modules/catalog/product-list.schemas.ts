import { z } from "zod";

export const PRODUCT_SORTS = [
  "relevance",
  "best-selling",
  "newest",
  "most-viewed",
  "top-rated",
  "lowest-price",
  "highest-price",
  "biggest-discount",
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Must be a slug");

/** Where a page ended: the last product's rank (`product-list.service.ts`). */
const cursor = z
  .string()
  .regex(/^[01](_-?\d{1,16}(\.\d{1,16})?){2}_[0-9a-f]{24}$/, "Bad cursor");

export const listProductsQuery = z.strictObject({
  category: slug.optional(),
  brand: slug.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(PRODUCT_SORTS).optional(),
  cursor: cursor.optional(),
});
export type ListProductsQuery = z.infer<typeof listProductsQuery>;

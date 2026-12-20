import { z } from "zod";

import { cursorPattern } from "../../lib/ranked-page.js";

export const STORE_SORTS = [
  "popular",
  "liked",
  "rating",
  "products",
  "newest",
] as const;
export type StoreSort = (typeof STORE_SORTS)[number];

/** "4.5 stars & up" (PRD §12.10). */
export const STORE_RATINGS = [4.5, 4] as const;
/** Vendora is `official`, whatever its business type. */
export const STORE_TYPES = ["official", "company", "individual"] as const;
export type StoreType = (typeof STORE_TYPES)[number];

/** Comma-separated, any of them. */
const listOf = (item: string, message: string) =>
  z
    .string()
    .max(1000)
    .regex(new RegExp(`^${item}(?:,${item})*$`), message)
    .transform((text) => text.split(","));
const flag = z.literal("1");

export const listStoresQuery = z.strictObject({
  q: z.string().trim().max(100).optional(),
  cat: listOf("[a-z0-9]+(?:-[a-z0-9]+)*", "Must be slugs").optional(),
  country: listOf("[A-Z]{2}", "Must be ISO-2 countries").optional(),
  rating: z.enum(STORE_RATINGS.map(String)).transform(Number).optional(),
  type: listOf(
    `(?:${STORE_TYPES.join("|")})`,
    "Must be store types",
  ).optional(),
  deals: flag.optional(),
  fast1d: flag.optional(),
  sort: z.enum(STORE_SORTS).default("popular"),
  cursor: z.string().regex(cursorPattern(2), "Bad cursor").optional(),
  facets: flag.optional(),
});
export type ListStoresQuery = z.infer<typeof listStoresQuery>;

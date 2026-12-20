import { z } from "zod";

import { cursorPattern } from "../../lib/ranked-page.js";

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
/** The flash deals' own (PRD §12.11). */
export const DEAL_SORTS = [
  "biggest-discount",
  "ending-soon",
  "best-selling",
  "lowest-price",
  "newest",
] as const;
export type ProductSort =
  (typeof PRODUCT_SORTS)[number] | (typeof DEAL_SORTS)[number];

/** "4 stars & up", "25% off or more"; 1 is any sale (PRD §4.17). */
export const RATING_STEPS = [4, 3] as const;
export const DISCOUNT_STEPS = [1, 10, 25, 50] as const;

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const slug = z.string().regex(new RegExp(`^${SLUG}$`), "Must be a slug");
const slugs = z
  .string()
  .max(1000)
  .regex(new RegExp(`^${SLUG}(?:,${SLUG})*$`), "Must be slugs")
  .transform((text) => text.split(","));
const flag = z.literal("1");
const cents = z
  .string()
  .regex(/^\d{1,10}$/, "Must be cents")
  .transform(Number);
const step = (steps: readonly number[]) =>
  z.enum(steps.map(String)).transform(Number);

/** Where a page ended: the last product's rank (`lib/ranked-page.ts`). */
const cursor = z.string().regex(cursorPattern(3), "Bad cursor");

/** `attr.<key>=v1,v2` and `attr.<key>_min=…` as one `attrs` object. */
function gatherAttrs(query: unknown) {
  const entries = Object.entries(query as Record<string, unknown>);
  const isAttr = ([key]: [string, unknown]) => key.startsWith("attr.");
  return {
    attrs: Object.fromEntries(
      entries.filter(isAttr).map(([key, value]) => [key.slice(5), value]),
    ),
    // After it: a parameter really called `attrs` is refused as a string.
    ...Object.fromEntries(entries.filter((entry) => !isAttr(entry))),
  };
}

const filters = z.strictObject({
  category: slug.optional(),
  brand: slugs.optional(),
  seller: slugs.optional(),
  price_min: cents.optional(),
  price_max: cents.optional(),
  rating: step(RATING_STEPS).optional(),
  discount_min: step(DISCOUNT_STEPS).optional(),
  in_stock: flag.optional(),
  ships_within: flag.optional(),
  warranty: flag.optional(),
  attrs: z.record(
    z.string().regex(/^[a-z][a-z0-9_]{0,60}$/, "Bad attribute"),
    z
      .string()
      .max(1000)
      .regex(/^(\d+\.\d+|[a-z0-9_]+(,[a-z0-9_]+)*)$/, "Bad value"),
  ),
  cursor: cursor.optional(),
  facets: flag.optional(),
});

export const listProductsQuery = z.preprocess(
  gatherAttrs,
  filters.extend({
    q: z.string().trim().max(100).optional(),
    sort: z.enum(PRODUCT_SORTS).optional(),
  }),
);
export type ListProductsQuery = z.infer<typeof listProductsQuery>;

export const listDealsQuery = z.preprocess(
  gatherAttrs,
  filters.extend({ sort: z.enum(DEAL_SORTS).default("biggest-discount") }),
);
export type ListDealsQuery = z.infer<typeof listDealsQuery>;

/** What both lists are filtered by. */
export type ProductFilters = z.infer<typeof filters>;

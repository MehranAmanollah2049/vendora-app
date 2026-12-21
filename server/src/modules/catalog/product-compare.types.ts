import type { PublicProductCard } from "./product-card.types.js";
import type { PublicSpec } from "./product-detail.types.js";

/** `GET /products/compare` (PRD §7.3, §12.12), in one language. */
export type PublicComparison = {
  /** The leaf all of them are in. */
  category: { slug: string; name: string };
  /** In the asked order. */
  products: (PublicProductCard & {
    /** The offer whose price is shown, for "Add to cart"; `null` when sold
     * out. */
    offerId: string | null;
    sales30d: number;
    sellerCount: number;
    /** The filled-in ones, by attribute key. */
    specs: Record<string, PublicSpec>;
    /** From the AI review summary (PRD §4.15.2): up to 2, a few words each. */
    pros: string[];
    con: string | null;
  })[];
  /** The attributes at least one of them has, in the category's order. */
  groups: {
    name: string;
    attributes: {
      key: string;
      name: string;
      better: "higher" | "lower" | null;
    }[];
  }[];
};

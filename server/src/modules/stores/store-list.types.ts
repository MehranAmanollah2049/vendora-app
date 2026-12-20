import type { StoreType } from "./store-list.schemas.js";

/** `meta.facets` of `GET /stores` (PRD §7.3), in one language. Every count
 * follows all the filters except the facet's own. */
export type PublicStoreFacets = {
  /** The top categories the stores sell in, in the menu's order. */
  categories: { slug: string; name: string; count: number }[];
  /** The ones with the most stores first. */
  countries: { code: string; name: string; count: number }[];
  /** How many stores each choice leaves, by its value. */
  rating: Record<string, number>;
  type: Record<StoreType, number>;
  deals: number;
  fast1d: number;
};

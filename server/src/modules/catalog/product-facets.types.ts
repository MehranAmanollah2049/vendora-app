/** `meta.facets` of `GET /products` (PRD §7.3), in one language. Every count
 * follows all the filters except the facet's own. */
export type PublicFacets = {
  category: {
    /** From the top down to the level shown; empty at the top. */
    path: { slug: string; name: string; count: number }[];
    /** The level's categories. On a leaf: itself and its siblings. */
    options: {
      slug: string;
      name: string;
      icon: string | null;
      count: number;
      hasChildren: boolean;
    }[];
  };
  brands: { slug: string; name: string; count: number }[];
  /** Cents; `null` when nothing is in stock. */
  price: { min: number; max: number } | null;
  attributes: PublicAttributeFacet[];
  /** How many products each choice leaves, by its value. */
  rating: Record<string, number>;
  discount: Record<string, number>;
  sellers: {
    slug: string;
    name: string;
    isPlatform: boolean;
    count: number;
  }[];
  inStock: number;
  shipsWithin: number;
  warranty: number;
};

export type PublicAttributeFacet = { key: string; name: string } & (
  | {
      type: "select" | "multiselect" | "color";
      options: {
        value: string;
        label: string;
        hex: string | null;
        count: number;
      }[];
    }
  | { type: "number"; unit: string | null; min: number; max: number }
  | { type: "boolean"; count: number }
);

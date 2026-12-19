// Written from PRD §7.3, already in the page's language.
export type ProductCardData = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: { slug: string; name: string } | null;
  rating: { avg: number; count: number };
  /** Colors in stock: the first 4, and how many more. */
  colors: { options: { label: string; hex: string }[]; more: number };
  /** Cents. */
  price: number;
  oldPrice: number | null;
  discountPct: number;
  stock: number;
};

/** `meta` of `GET /products`. */
export type ProductListMeta = {
  /** `null` on the last page. */
  nextCursor: string | null;
  total: number;
};

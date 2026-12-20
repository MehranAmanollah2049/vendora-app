// Written from PRD §7.3, already in the page's language.
export type StoreReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  /** "Omar F." */
  author: string;
  createdAt: string;
  product: { slug: string; title: string };
  /** "Black · 256 GB", or empty. */
  variantLabel: string;
};

/** `meta` of `GET /stores/:slug/reviews`. */
export type StoreReviewsMeta = {
  nextCursor: string | null;
  total: number;
  /** Reviews per number of stars, "5" to "1". */
  stars: Record<string, number>;
};

/** Something the person received from a store. */
export type Reviewable = {
  productId: string;
  title: string;
  image: string;
  variantLabel: string;
  deliveredAt: string;
  reviewed: boolean;
};

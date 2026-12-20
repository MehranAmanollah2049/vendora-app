/** A buyer's review on the store's page (PRD §7.3), in one language. */
export type PublicStoreReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  /** "Omar F." */
  author: string;
  createdAt: string;
  product: { slug: string; title: string };
  /** "Black · 256 GB"; empty for a product without variants. */
  variantLabel: string;
};

/** One of the caller's products from a store. */
export type PublicReviewable = {
  productId: string;
  title: string;
  image: string;
  variantLabel: string;
  deliveredAt: string;
  reviewed: boolean;
};

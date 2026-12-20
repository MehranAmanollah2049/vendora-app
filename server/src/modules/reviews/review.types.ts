import type { ReviewFields } from "./review.model.js";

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

/** A review on the product's page (PRD §7.3), as it was written. */
export type PublicReview = {
  id: string;
  rating: number;
  recommend: ReviewFields["recommend"] | null;
  title: string;
  pros: string[];
  cons: string[];
  body: string;
  /** "Omar F." */
  author: string;
  isBuyer: boolean;
  /** "Black · 256 GB"; empty when not bought here, or without variants. */
  variantLabel: string;
  /** The name of the store it was bought from. */
  store: string | null;
  likes: number;
  dislikes: number;
  createdAt: string;
};

/** The caller's own review of a product, whatever its status. */
export type PublicOwnReview = Pick<
  PublicReview,
  "id" | "rating" | "recommend" | "title" | "pros" | "cons" | "body"
> & { status: ReviewFields["status"] };

/** The caller's vote, and the counts with it. */
export type PublicVote = {
  id: string;
  value: 1 | -1 | 0;
  likes: number;
  dislikes: number;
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

import type { ReviewValues } from "./schemas";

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

/** A review on the product's page. */
export type ProductReview = {
  id: string;
  rating: number;
  recommend: ReviewValues["recommend"] | null;
  title: string;
  pros: string[];
  cons: string[];
  body: string;
  /** "Omar F." */
  author: string;
  isBuyer: boolean;
  /** "Black · 256 GB", or empty. */
  variantLabel: string;
  /** Where it was bought. */
  store: string | null;
  likes: number;
  dislikes: number;
  createdAt: string;
};

/** `meta` of `GET /products/:id/reviews`: of all of them, not only what the
 * filter leaves. */
export type ProductReviewsMeta = StoreReviewsMeta & { avg: number };

/** The person's vote, and the counts with it. */
export type ReviewVote = {
  id: string;
  value: 1 | -1 | 0;
  likes: number;
  dislikes: number;
};

/** `GET /products/:id/reviews/me`. */
export type OwnReviews = {
  review:
    | (Pick<
        ProductReview,
        "id" | "rating" | "recommend" | "title" | "pros" | "cons" | "body"
      > & { status: "pending" | "approved" | "rejected" | "hidden" })
    | null;
  votes: ReviewVote[];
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

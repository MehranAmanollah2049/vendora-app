import type { ReviewFields } from "./review.model.js";

/** The text as written, when the post shows translated (PRD §4.15). */
export type Original<W> = (W & { lang: string }) | null;

/** A buyer's review on the store's page (PRD §7.3), in one language. */
export type PublicStoreReview = {
  id: string;
  rating: number;
  title: string;
  body: string;
  /** "Omar F." */
  author: string;
  /** Their profile photo; `null`: initials. */
  authorPhoto: string | null;
  createdAt: string;
  product: { slug: string; title: string };
  /** "Black · 256 GB"; empty for a product without variants. */
  variantLabel: string;
  original: Original<Pick<PublicStoreReview, "title" | "body">>;
};

/** A review on the product's page (PRD §7.3), in the page's language. */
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
  /** Their profile photo; `null`: initials. */
  authorPhoto: string | null;
  isBuyer: boolean;
  /** "Black · 256 GB"; empty when not bought here, or without variants. */
  variantLabel: string;
  /** The name of the store it was bought from. */
  store: string | null;
  likes: number;
  dislikes: number;
  createdAt: string;
  original: Original<Pick<PublicReview, "title" | "body" | "pros" | "cons">>;
};

/** The caller's own review of a product, whatever its status. */
export type PublicOwnReview = Pick<
  PublicReview,
  | "id"
  | "rating"
  | "recommend"
  | "title"
  | "pros"
  | "cons"
  | "body"
  | "original"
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

/** The product a person's post is on, in one language. */
export type PostProduct = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
};

/** One of the caller's reviews in Account → Reviews & questions (PRD §7.3),
 * whatever its status. */
export type PublicMyReview = PublicOwnReview &
  Pick<
    PublicReview,
    "isBuyer" | "variantLabel" | "likes" | "dislikes" | "createdAt"
  > & {
    /** Why it was rejected or hidden. */
    reason: string | null;
    product: PostProduct;
  };

/** Both tabs' counts, beside either page. */
export type MyPostCounts = { reviews: number; questions: number };

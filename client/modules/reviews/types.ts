import type { ReviewValues } from "./schemas";

/** The text as it was written, when the post shows translated (PRD §4.15);
 * `lang` is its language code. */
export type Original<W> = (W & { lang: string }) | null;

// Written from PRD §7.3, already in the page's language.
export type StoreReview = {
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
  /** "Black · 256 GB", or empty. */
  variantLabel: string;
  original: Original<Pick<StoreReview, "title" | "body">>;
};

/** A review on the product's page, in the page's language. */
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
  /** Their profile photo; `null`: initials. */
  authorPhoto: string | null;
  isBuyer: boolean;
  /** "Black · 256 GB", or empty. */
  variantLabel: string;
  /** Where it was bought. */
  store: string | null;
  likes: number;
  dislikes: number;
  createdAt: string;
  original: Original<Pick<ProductReview, "title" | "body" | "pros" | "cons">>;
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
        | "id"
        | "rating"
        | "recommend"
        | "title"
        | "pros"
        | "cons"
        | "body"
        | "original"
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

/** A post's status (PRD §4.15.1): only `approved` ones are public. */
export type PostStatus = "pending" | "approved" | "rejected" | "hidden";

/** The product a person's post is on. */
export type PostProduct = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
};

/** `GET /me/reviews`: one of the person's reviews, whatever its status. */
export type MyReview = NonNullable<OwnReviews["review"]> &
  Pick<
    ProductReview,
    "isBuyer" | "variantLabel" | "likes" | "dislikes" | "createdAt"
  > & {
    /** Why an admin rejected or hid it. */
    reason: string | null;
    product: PostProduct;
  };

/** `meta` of `GET /me/reviews` and `GET /me/questions`. */
export type MyPostsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: { reviews: number; questions: number };
};

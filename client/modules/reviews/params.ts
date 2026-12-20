import { parseAsNumberLiteral, parseAsStringLiteral } from "nuqs/server";

/** A product's reviews, the default first (PRD §4.15). */
export const REVIEW_SORTS = ["helpful", "newest", "buyers"] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];
export const STARS = [5, 4, 3, 2, 1] as const;

/** Beside the chosen variant and seller in the product page's URL. */
export const reviewParsers = {
  reviews: parseAsStringLiteral(REVIEW_SORTS).withDefault("helpful"),
  stars: parseAsNumberLiteral(STARS),
};

import { z } from "zod";

import { cursorPattern } from "../../lib/ranked-page.js";
import { RECOMMENDS } from "./review.model.js";
import { VOTE_TARGETS } from "./vote.model.js";

export const listStoreReviewsQuery = z.strictObject({
  cursor: z.string().regex(cursorPattern(1), "Bad cursor").optional(),
});
export type ListStoreReviewsQuery = z.infer<typeof listStoreReviewsQuery>;

/** `GET /me/reviews` and `GET /me/questions`: 20 per page. */
export const myPostsQuery = z.strictObject({
  page: z
    .string()
    .regex(/^[1-9]\d{0,4}$/, "Must be a page number")
    .default("1")
    .transform(Number),
});
export type MyPostsQuery = z.infer<typeof myPostsQuery>;

const id = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const REVIEW_SORTS = ["helpful", "newest", "buyers"] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

export const listReviewsQuery = z.strictObject({
  sort: z.enum(REVIEW_SORTS).default("helpful"),
  stars: z
    .string()
    .regex(/^[1-5]$/, "Must be 1 to 5")
    .transform(Number)
    .optional(),
  limit: z
    .string()
    .regex(/^([1-9]|10)$/, "Must be 1 to 10")
    .default("3")
    .transform(Number),
  cursor: z.string().regex(cursorPattern(2), "Bad cursor").optional(),
});
export type ListReviewsQuery = z.infer<typeof listReviewsQuery>;

export const voteParams = z.strictObject({
  targetType: z.enum(VOTE_TARGETS),
  targetId: id,
});
export type VoteParams = z.infer<typeof voteParams>;
export const voteBody = z.strictObject({
  value: z.union([z.literal(1), z.literal(-1)]),
});
export type VoteBody = z.infer<typeof voteBody>;

export const reviewParams = z.strictObject({ id });
export type ReviewParams = z.infer<typeof reviewParams>;

const points = z.array(z.string().trim().min(2).max(80)).max(5).default([]);

/** PRD §3.16. */
export const postReviewBody = z.strictObject({
  rating: z.number().int().min(1).max(5),
  recommend: z.enum(RECOMMENDS).optional(),
  title: z.string().trim().min(3).max(80),
  pros: points,
  cons: points,
  body: z.string().trim().min(1).max(2000),
  /** The slug of the store whose page a new one is written on. */
  store: z.string().max(100).optional(),
});
export type PostReviewBody = z.infer<typeof postReviewBody>;

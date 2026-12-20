import { z } from "zod";

import { cursorPattern } from "../../lib/ranked-page.js";
import { RECOMMENDS } from "./review.model.js";

export const listStoreReviewsQuery = z.strictObject({
  cursor: z.string().regex(cursorPattern(1), "Bad cursor").optional(),
});
export type ListStoreReviewsQuery = z.infer<typeof listStoreReviewsQuery>;

export const reviewParams = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id"),
});
export type ReviewParams = z.infer<typeof reviewParams>;

const points = z.array(z.string().trim().min(2).max(80)).max(5).default([]);

/** PRD §3.16. */
export const postReviewBody = z.strictObject({
  rating: z.number().int().min(1).max(5),
  recommend: z.enum(RECOMMENDS).optional(),
  title: z.string().trim().min(3).max(80),
  pros: points,
  cons: points,
  body: z.string().trim().min(10).max(2000),
  /** The slug of the store whose page it is written on. */
  store: z.string().max(100).optional(),
});
export type PostReviewBody = z.infer<typeof postReviewBody>;

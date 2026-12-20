import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  listReviewableController,
  listStoreReviewsController,
  postReviewController,
} from "./review.controller.js";
import {
  listStoreReviewsQuery,
  postReviewBody,
  reviewParams,
} from "./review.schemas.js";

export const reviewRoutes = Router();

reviewRoutes.get(
  "/stores/:slug/reviews",
  validate({ query: listStoreReviewsQuery }),
  listStoreReviewsController,
);
reviewRoutes.get(
  "/stores/:slug/reviewable",
  noStore,
  authenticate,
  listReviewableController,
);
reviewRoutes.put(
  "/products/:id/reviews/me",
  noStore,
  authenticate,
  validate({ params: reviewParams, body: postReviewBody }),
  postReviewController,
);

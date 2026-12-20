import { Router } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import {
  deleteReviewController,
  listReviewableController,
  listReviewsController,
  listStoreReviewsController,
  ownReviewController,
  saveReviewController,
  voteController,
} from "./review.controller.js";
import {
  listReviewsQuery,
  listStoreReviewsQuery,
  postReviewBody,
  reviewParams,
  voteBody,
  voteParams,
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
// Not cached: who edits or deletes their public review sees it gone at once.
reviewRoutes.get(
  "/products/:id/reviews",
  noStore,
  validate({ params: reviewParams, query: listReviewsQuery }),
  listReviewsController,
);
reviewRoutes
  .route("/products/:id/reviews/me")
  .all(noStore, authenticate)
  .get(validate({ params: reviewParams }), ownReviewController)
  .put(
    validate({ params: reviewParams, body: postReviewBody }),
    saveReviewController,
  )
  .delete(validate({ params: reviewParams }), deleteReviewController);
reviewRoutes
  .route("/votes/:targetType/:targetId")
  .all(noStore, authenticate)
  .put(validate({ params: voteParams, body: voteBody }), voteController)
  .delete(validate({ params: voteParams }), voteController);

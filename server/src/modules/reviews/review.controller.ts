import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { authOf } from "../../middleware/authenticate.js";
import type {
  ListStoreReviewsQuery,
  PostReviewBody,
  ReviewParams,
} from "./review.schemas.js";
import {
  listReviewable,
  listStoreReviews,
  postReview,
} from "./review.service.js";

export const listStoreReviewsController: RequestHandler = async (req, res) => {
  const { cursor } = req.query as ListStoreReviewsQuery;
  const { items, ...meta } = await listStoreReviews(
    req.params.slug as string,
    cursor,
    requestLocale(req),
  );
  cachePublicly(res).json({ data: items, meta });
};

export const listReviewableController: RequestHandler = async (req, res) => {
  const data = await listReviewable(
    authOf(req).user._id,
    req.params.slug as string,
    requestLocale(req),
  );
  res.json({ data });
};

export const postReviewController: RequestHandler = async (req, res) => {
  const { id } = req.params as ReviewParams;
  const body = req.body as PostReviewBody;
  const data = await postReview(authOf(req).user._id, id, body);
  res.status(201).json({ data });
};

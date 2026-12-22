import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { authOf } from "../../middleware/authenticate.js";
import type {
  ListReviewsQuery,
  ListStoreReviewsQuery,
  MyPostsQuery,
  PostReviewBody,
  ReviewParams,
  VoteBody,
  VoteParams,
} from "./review.schemas.js";
import {
  deleteReview,
  listReviewable,
  listReviews,
  listMyReviews,
  listStoreReviews,
  ownReview,
  saveReview,
} from "./review.service.js";
import { setVote } from "./vote.service.js";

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

export const listReviewsController: RequestHandler = async (req, res) => {
  const { id } = req.params as ReviewParams;
  const query = req.query as unknown as ListReviewsQuery;
  const { items, ...meta } = await listReviews(id, query, requestLocale(req));
  res.json({ data: items, meta });
};

export const myReviewsController: RequestHandler = async (req, res) => {
  const { page } = req.query as unknown as MyPostsQuery;
  res.json(await listMyReviews(authOf(req).user._id, page, requestLocale(req)));
};

export const ownReviewController: RequestHandler = async (req, res) => {
  const { id } = req.params as ReviewParams;
  res.json({
    data: await ownReview(authOf(req).user._id, id, requestLocale(req)),
  });
};

export const saveReviewController: RequestHandler = async (req, res) => {
  const { id } = req.params as ReviewParams;
  const body = req.body as PostReviewBody;
  const { created, ...data } = await saveReview(authOf(req).user._id, id, body);
  res.status(created ? 201 : 200).json({ data });
};

export const deleteReviewController: RequestHandler = async (req, res) => {
  const { id } = req.params as ReviewParams;
  await deleteReview(authOf(req).user._id, id);
  res.status(204).end();
};

/** `PUT` sets the vote, `DELETE` (without a body) takes it back. */
export const voteController: RequestHandler = async (req, res) => {
  const { targetType, targetId } = req.params as VoteParams;
  const value = req.method === "DELETE" ? 0 : (req.body as VoteBody).value;
  const data = await setVote(authOf(req).user._id, targetType, targetId, value);
  res.json({ data });
};

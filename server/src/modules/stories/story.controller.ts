import type { Request, RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { authOf } from "../../middleware/authenticate.js";
import { storeOf } from "../seller/seller.guard.js";
import "./auto-stories.service.js";
import {
  createHighlight,
  deleteHighlight,
  ownHighlights,
  storeHighlights,
  updateHighlight,
} from "./highlight.service.js";
import type {
  CommentBody,
  CursorQuery,
  HighlightPatchBody,
  NewHighlightBody,
  PostStoriesBody,
  VideoTokenBody,
} from "./story.schemas.js";
import {
  deleteComment,
  listComments,
  listViewers,
  postComment,
  restoreComment,
  setStoryLike,
} from "./story-social.service.js";
import { storeVideo, videoToken } from "./story-upload.js";
import {
  deleteStory,
  myStories,
  ownStories,
  postStories,
  recordClick,
  recordView,
  storeStories,
  storyFeed,
} from "./story.service.js";

const idOf = (req: Request) => req.params.id as string;
const cursorOf = (req: Request) => (req.query as CursorQuery).cursor;

export const feedController: RequestHandler = async (req, res) => {
  const { rings, until } = await storyFeed(requestLocale(req));
  cachePublicly(res, until).json({ data: rings });
};

export const storeStoriesController: RequestHandler = async (req, res) => {
  const data = await storeStories(
    req.params.slug as string,
    requestLocale(req),
  );
  cachePublicly(res).json({ data });
};

export const storeHighlightsController: RequestHandler = async (req, res) => {
  const data = await storeHighlights(
    req.params.slug as string,
    requestLocale(req),
  );
  cachePublicly(res).json({ data });
};

export const myStoriesController: RequestHandler = async (req, res) => {
  res.json({ data: await myStories(authOf(req).user._id) });
};

export const viewController: RequestHandler = async (req, res) => {
  await recordView(authOf(req).user, idOf(req));
  res.status(204).end();
};

export const clickController: RequestHandler = async (req, res) => {
  await recordClick(idOf(req));
  res.status(204).end();
};

export const likeController: RequestHandler = async (req, res) => {
  const liked = req.method === "PUT";
  res.json({
    data: await setStoryLike(authOf(req).user._id, idOf(req), liked),
  });
};

export const commentsController: RequestHandler = async (req, res) => {
  const { items, nextCursor } = await listComments(idOf(req), cursorOf(req));
  res.json({ data: items, meta: { nextCursor } });
};

export const postCommentController: RequestHandler = async (req, res) => {
  const { body, parentId } = req.body as CommentBody;
  const data = await postComment(
    authOf(req).user._id,
    idOf(req),
    body,
    parentId,
  );
  res.status(201).json({ data });
};

export const deleteCommentController: RequestHandler = async (req, res) => {
  await deleteComment(authOf(req).user, idOf(req));
  res.status(204).end();
};

export const restoreCommentController: RequestHandler = async (req, res) => {
  await restoreComment(authOf(req).user, idOf(req));
  res.status(204).end();
};

// --- Seller (and admins for Vendora) ---

export const ownStoriesController: RequestHandler = async (req, res) => {
  res.json({ data: await ownStories(storeOf(req), requestLocale(req)) });
};

export const postStoriesController: RequestHandler = async (req, res) => {
  const { stories } = req.body as PostStoriesBody;
  const data = await postStories(storeOf(req), stories, requestLocale(req));
  res.status(201).json({ data });
};

export const deleteStoryController: RequestHandler = async (req, res) => {
  await deleteStory(storeOf(req), idOf(req));
  res.status(204).end();
};

export const viewersController: RequestHandler = async (req, res) => {
  const { items, nextCursor } = await listViewers(
    storeOf(req),
    idOf(req),
    cursorOf(req),
  );
  res.json({ data: items, meta: { nextCursor } });
};

export const ownHighlightsController: RequestHandler = async (req, res) => {
  res.json({ data: await ownHighlights(storeOf(req)) });
};

export const createHighlightController: RequestHandler = async (req, res) => {
  const data = await createHighlight(
    storeOf(req),
    req.body as NewHighlightBody,
  );
  res.status(201).json({ data });
};

export const updateHighlightController: RequestHandler = async (req, res) => {
  const data = await updateHighlight(
    storeOf(req),
    idOf(req),
    req.body as HighlightPatchBody,
  );
  res.json({ data });
};

export const deleteHighlightController: RequestHandler = async (req, res) => {
  await deleteHighlight(storeOf(req), idOf(req));
  res.status(204).end();
};

export const videoTokenController: RequestHandler = async (req, res) => {
  const { contentType } = req.body as VideoTokenBody;
  res.status(201).json({ data: await videoToken(storeOf(req), contentType) });
};

export const uploadVideoController: RequestHandler = async (req, res) => {
  const data = await storeVideo(
    storeOf(req),
    (req.query as { key: string }).key,
    req.file!.buffer,
  );
  res.status(201).json({ data });
};

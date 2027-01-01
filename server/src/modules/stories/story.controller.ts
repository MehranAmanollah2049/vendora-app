import type { Request, RequestHandler } from "express";

import { authSettings } from "../../config/auth.js";
import { ValidationError } from "../../lib/errors.js";
import { requestLocale } from "../../lib/locale.js";
import { verifyAccessToken } from "../../lib/tokens.js";
import { cachePublicly } from "../../lib/public-cache.js";
import { authOf } from "../../middleware/authenticate.js";
import { readAccessCookie } from "../auth/auth.cookies.js";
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
  CommentLikeBody,
  CursorQuery,
  EditCommentBody,
  HighlightPatchBody,
  NewHighlightBody,
  PostStoriesBody,
  StoryPatchBody,
  VideoTokenBody,
  ChunkedBody,
  ChunkQuery,
} from "./story.schemas.js";
import {
  deleteComment,
  editComment,
  likeComment,
  listComments,
  listViewers,
  postComment,
  restoreComment,
  setStoryLike,
} from "./story-social.service.js";
import { storeVideo, videoToken } from "./story-upload.js";
import { completeChunked, putChunk, startChunked } from "./story-chunks.js";
import {
  deleteStory,
  editStory,
  myStories,
  ownStories,
  postStories,
  recordClick,
  recordGuestView,
  recordView,
  storeStories,
  storyFeed,
} from "./story.service.js";

const idOf = (req: Request) => req.params.id as string;
const cursorOf = (req: Request) => (req.query as CursorQuery).cursor;

// Live stories are never cached: a new batch (Run now included) must show
// at once, red rings and all (owner, 2026-12-31).
// shortcut: every visit reads the database; cache with a batch version in
// the key if traffic grows.
export const feedController: RequestHandler = async (req, res) => {
  const data = await storyFeed(requestLocale(req));
  res.set("Cache-Control", "no-store").json({ data });
};

export const storeStoriesController: RequestHandler = async (req, res) => {
  const data = await storeStories(
    req.params.slug as string,
    requestLocale(req),
  );
  res.set("Cache-Control", "no-store").json({ data });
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

export const guestViewController: RequestHandler = async (req, res) => {
  await recordGuestView(deviceOf(req), idOf(req));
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

export const editCommentController: RequestHandler = async (req, res) => {
  const { body } = req.body as EditCommentBody;
  const data = await editComment(authOf(req).user, idOf(req), body);
  res.json({ data });
};

/** The browser's own id (`X-Device-Id`), for guests' comment likes. */
const DEVICE_ID = /^[\w-]{16,64}$/;

/** Who likes: the signed-in person, else the guest's device. A like is
 * harmless, so a valid access token is enough (no session lookup). */
async function voterOf(req: Request): Promise<string> {
  const token = readAccessCookie(req);
  if (token) {
    const result = await verifyAccessToken(token, authSettings().accessSecret);
    if (result.ok) return `user:${result.claims.userId}`;
  }
  return `device:${deviceOf(req)}`;
}

function deviceOf(req: Request): string {
  const device = req.get("x-device-id");
  if (!device || !DEVICE_ID.test(device)) {
    throw new ValidationError({ device: "A device id is required" });
  }
  return device;
}

export const likeCommentController: RequestHandler = async (req, res) => {
  const { liked } = req.body as CommentLikeBody;
  const likeCount = await likeComment(await voterOf(req), idOf(req), liked);
  res.json({ data: { likeCount } });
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

export const editStoryController: RequestHandler = async (req, res) => {
  const data = await editStory(
    storeOf(req),
    idOf(req),
    req.body as StoryPatchBody,
    requestLocale(req),
  );
  res.json({ data });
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
  res.json({
    data: await ownHighlights(storeOf(req), requestLocale(req)),
  });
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

export const startChunkedController: RequestHandler = async (req, res) => {
  const { contentType, size } = req.body as ChunkedBody;
  res
    .status(201)
    .json({ data: await startChunked(storeOf(req), contentType, size) });
};

export const putChunkController: RequestHandler = async (req, res) => {
  const { offset } = req.query as unknown as ChunkQuery;
  // `express.raw` leaves `{}` when the body isn't a piece.
  const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  res.json({
    data: await putChunk(storeOf(req), idOf(req), offset, data),
  });
};

export const completeChunkedController: RequestHandler = async (req, res) => {
  res
    .status(201)
    .json({ data: await completeChunked(storeOf(req), idOf(req)) });
};

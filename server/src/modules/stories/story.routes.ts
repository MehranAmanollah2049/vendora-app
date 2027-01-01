import express, { Router } from "express";
import { z } from "zod";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  clickController,
  commentsController,
  completeChunkedController,
  createHighlightController,
  deleteCommentController,
  deleteHighlightController,
  deleteStoryController,
  editStoryController,
  editCommentController,
  feedController,
  likeCommentController,
  likeController,
  myStoriesController,
  ownHighlightsController,
  ownStoriesController,
  postCommentController,
  postStoriesController,
  putChunkController,
  restoreCommentController,
  startChunkedController,
  storeHighlightsController,
  storeStoriesController,
  updateHighlightController,
  uploadVideoController,
  videoTokenController,
  viewController,
  viewersController,
  guestViewController,
} from "./story.controller.js";
import { requireStoryStore } from "./story.guard.js";
import { MAX_CHUNK_BYTES } from "./story-chunks.js";
import {
  chunkedBody,
  chunkQuery,
  commentBody,
  commentLikeBody,
  cursorQuery,
  editCommentBody,
  highlightPatchBody,
  newHighlightBody,
  postStoriesBody,
  storyParams,
  storyPatchBody,
  videoTokenBody,
} from "./story.schemas.js";
import { videoUpload } from "./story-upload.js";

/** Stories (PRD §4.26, §7.3). */
export const storyRoutes = Router();

const perUser = (name: string, limit: number, windowSeconds: number) =>
  rateLimit({ name, limit, windowSeconds }, (req) => authOf(req).user.id);
const commentsPerUser = perUser("story-comment:user", 20, 60 * 60);
const uploadsPerUser = perUser("story-upload:user", 60, 60 * 60);
// A 50 MB video in 64 KB pieces is 800 of them.
const chunksPerUser = perUser("story-chunk:user", 3000, 60 * 60);
const clicksPerIp = rateLimit({
  name: "story-click:ip",
  limit: 60,
  windowSeconds: 60,
});
const guestViewsPerIp = rateLimit({
  name: "story-guest-view:ip",
  limit: 120,
  windowSeconds: 60,
});
const commentLikesPerIp = rateLimit({
  name: "story-comment-like:ip",
  limit: 120,
  windowSeconds: 60,
});
const params = validate({ params: storyParams });
const cursor = validate({ query: cursorQuery });
const seller = [noStore, authenticate, requireStoryStore];

storyRoutes.get("/stories", feedController);
storyRoutes.get("/stores/:slug/stories", storeStoriesController);
storyRoutes.get("/stores/:slug/highlights", storeHighlightsController);
storyRoutes.get("/me/stories", noStore, authenticate, myStoriesController);

storyRoutes.post(
  "/stories/:id/view",
  noStore,
  authenticate,
  params,
  viewController,
);
storyRoutes.post("/stories/:id/click", clicksPerIp, params, clickController);
storyRoutes.post(
  "/stories/:id/guest-view",
  guestViewsPerIp,
  params,
  guestViewController,
);
storyRoutes
  .route("/stories/:id/like")
  .all(noStore, authenticate, params)
  .put(likeController)
  .delete(likeController);
storyRoutes.get(
  "/stories/:id/comments",
  noStore,
  params,
  cursor,
  commentsController,
);
storyRoutes.post(
  "/stories/:id/comments",
  noStore,
  authenticate,
  params,
  validate({ body: commentBody }),
  commentsPerUser,
  postCommentController,
);
storyRoutes.delete(
  "/stories/comments/:id",
  noStore,
  authenticate,
  params,
  deleteCommentController,
);
storyRoutes.patch(
  "/stories/comments/:id",
  noStore,
  authenticate,
  params,
  validate({ body: editCommentBody }),
  commentsPerUser,
  editCommentController,
);
// Guests too (by their device id), so no sign-in.
storyRoutes.post(
  "/stories/comments/:id/like",
  noStore,
  commentLikesPerIp,
  params,
  validate({ body: commentLikeBody }),
  likeCommentController,
);
storyRoutes.post(
  "/stories/comments/:id/restore",
  noStore,
  authenticate,
  params,
  restoreCommentController,
);

storyRoutes
  .route("/seller/stories")
  .all(...seller)
  .get(ownStoriesController)
  .post(validate({ body: postStoriesBody }), postStoriesController);
storyRoutes
  .route("/seller/stories/:id")
  .all(...seller, params)
  .patch(validate({ body: storyPatchBody }), editStoryController)
  .delete(deleteStoryController);
storyRoutes.get(
  "/seller/stories/:id/viewers",
  ...seller,
  params,
  cursor,
  viewersController,
);
storyRoutes
  .route("/seller/highlights")
  .all(...seller)
  .get(ownHighlightsController)
  .post(validate({ body: newHighlightBody }), createHighlightController);
storyRoutes
  .route("/seller/highlights/:id")
  .all(...seller, params)
  .patch(validate({ body: highlightPatchBody }), updateHighlightController)
  .delete(deleteHighlightController);

storyRoutes.post(
  "/uploads/videos/token",
  ...seller,
  validate({ body: videoTokenBody }),
  uploadsPerUser,
  videoTokenController,
);
storyRoutes.post(
  "/uploads/videos",
  ...seller,
  validate({
    query: z.strictObject({
      key: z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|mov)$/,
        ),
    }),
  }),
  uploadsPerUser,
  videoUpload,
  uploadVideoController,
);

// A story file in pieces (owner, 2026-12-30): each piece read only after
// the person and their store are known.
storyRoutes.post(
  "/uploads/chunked",
  ...seller,
  validate({ body: chunkedBody }),
  uploadsPerUser,
  startChunkedController,
);
storyRoutes.put(
  "/uploads/chunked/:id",
  ...seller,
  params,
  validate({ query: chunkQuery }),
  chunksPerUser,
  express.raw({ type: "application/octet-stream", limit: MAX_CHUNK_BYTES }),
  putChunkController,
);
storyRoutes.post(
  "/uploads/chunked/:id/complete",
  ...seller,
  params,
  chunksPerUser,
  completeChunkedController,
);

import { z } from "zod";

import { STORED_IMAGE_URL } from "../auth/auth.schemas.js";

import { STORY_KINDS } from "./story.model.js";

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, "Must be an id");

export const storyParams = z.strictObject({ id: objectId });
export type StoryParams = z.infer<typeof storyParams>;

export const cursorQuery = z.strictObject({ cursor: objectId.optional() });
export type CursorQuery = z.infer<typeof cursorQuery>;

export const commentBody = z.strictObject({
  body: z.string().trim().min(1).max(300),
  /** A reply: the comment it answers. */
  parentId: objectId.optional(),
});
export type CommentBody = z.infer<typeof commentBody>;

export const editCommentBody = z.strictObject({
  body: z.string().trim().min(1).max(300),
});
export type EditCommentBody = z.infer<typeof editCommentBody>;

export const commentLikeBody = z.strictObject({ liked: z.boolean() });
export type CommentLikeBody = z.infer<typeof commentLikeBody>;

/** `POST /seller/stories` (14B): 1–10, all or none. */
export const postStoriesBody = z.strictObject({
  stories: z
    .array(
      z.strictObject({
        media: z.string().max(200),
        mediaLow: z.string().max(200).optional(),
        kind: z.enum(STORY_KINDS),
        durationMs: z.number().int().min(1).max(30_500).optional(),
        caption: z.string().max(200).optional(),
        productIds: z.array(objectId).max(5).optional(),
      }),
    )
    .min(1)
    .max(10),
});
export type PostStoriesBody = z.infer<typeof postStoriesBody>;

/** `PATCH /seller/stories/:id`: a live story's caption and products. */
export const storyPatchBody = z.strictObject({
  caption: z.string().max(200).optional(),
  productIds: z.array(objectId).max(5).optional(),
});
export type StoryPatchBody = z.infer<typeof storyPatchBody>;

/** `POST /uploads/videos/token`: what the browser is about to send. */
export const videoTokenBody = z.strictObject({
  contentType: z.enum(["video/mp4", "video/quicktime"]),
  size: z
    .number()
    .int()
    .min(1)
    .max(50 * 1024 * 1024),
});
export type VideoTokenBody = z.infer<typeof videoTokenBody>;

/** A story file sent in pieces: a photo (shrunk in the browser, at most
 * 5 MB like `POST /uploads/images`) or a video (at most 50 MB). */
export const chunkedBody = z.discriminatedUnion("contentType", [
  z.strictObject({
    contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    size: z
      .number()
      .int()
      .min(1)
      .max(5 * 1024 * 1024),
  }),
  videoTokenBody,
]);
export type ChunkedBody = z.infer<typeof chunkedBody>;

export const chunkQuery = z.strictObject({
  offset: z.coerce.number().int().min(0),
});
export type ChunkQuery = z.infer<typeof chunkQuery>;

const title = z.string().trim().min(1).max(30);

export const newHighlightBody = z.strictObject({
  title,
  storyIds: z.array(objectId).max(100).optional(),
});
export type NewHighlightBody = z.infer<typeof newHighlightBody>;

export const highlightPatchBody = z
  .strictObject({
    title: title.optional(),
    storyIds: z.array(objectId).max(100).optional(),
    /** One of its stories; `null` goes back to the first. */
    coverId: objectId.nullable().optional(),
    /** An uploaded image instead of a story; `null` takes it off. */
    coverImage: z
      .string()
      .regex(STORED_IMAGE_URL, "Upload the image first")
      .nullable()
      .optional(),
  })
  .refine(
    (b) =>
      b.title !== undefined ||
      b.storyIds !== undefined ||
      b.coverId !== undefined ||
      b.coverImage !== undefined,
    {
      message: "Send a title or the stories",
    },
  );
export type HighlightPatchBody = z.infer<typeof highlightPatchBody>;

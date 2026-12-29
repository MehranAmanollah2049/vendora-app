import { z } from "zod";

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

/** `POST /seller/stories` (14B): 1–10, all or none. */
export const postStoriesBody = z.strictObject({
  stories: z
    .array(
      z.strictObject({
        media: z.string().max(200),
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
  })
  .refine((b) => b.title !== undefined || b.storyIds !== undefined, {
    message: "Send a title or the stories",
  });
export type HighlightPatchBody = z.infer<typeof highlightPatchBody>;

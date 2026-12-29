import { model, Schema, type Types } from "mongoose";

const VIEWS_KEPT_SECONDS = 7 * 24 * 60 * 60;

/** PRD §3.24: a signed-in person watched a story. */
export type StoryViewFields = {
  _id: Types.ObjectId;
  storyId: Types.ObjectId;
  userId: Types.ObjectId;
  at: Date;
};

const storyViewSchema = new Schema<StoryViewFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    at: { type: Date, required: true },
  },
  { versionKey: false },
);
storyViewSchema.index({ storyId: 1, userId: 1 }, { unique: true });
storyViewSchema.index({ storyId: 1, at: -1, _id: -1 });
storyViewSchema.index({ userId: 1, at: -1 });
storyViewSchema.index({ at: 1 }, { expireAfterSeconds: VIEWS_KEPT_SECONDS });

export const StoryView = model<StoryViewFields>("StoryView", storyViewSchema);

export type StoryLikeFields = {
  _id: Types.ObjectId;
  storyId: Types.ObjectId;
  userId: Types.ObjectId;
  createdAt: Date;
};

const storyLikeSchema = new Schema<StoryLikeFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
storyLikeSchema.index({ storyId: 1, userId: 1 }, { unique: true });
storyLikeSchema.index({ userId: 1, createdAt: -1 });

export const StoryLike = model<StoryLikeFields>("StoryLike", storyLikeSchema);

export type StoryCommentFields = {
  _id: Types.ObjectId;
  storyId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  /** A reply: the comment it answers (always a top-level one). */
  parentId?: Types.ObjectId | null;
  createdAt: Date;
  /** A delete; Undo clears it within 10 minutes. */
  deletedAt?: Date | null;
};

const storyCommentSchema = new Schema<StoryCommentFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, minlength: 1, maxlength: 300 },
    parentId: { type: Schema.Types.ObjectId, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
// A story's, oldest first.
storyCommentSchema.index({ storyId: 1, createdAt: 1, _id: 1 });
// A comment's replies, oldest first.
storyCommentSchema.index({ parentId: 1, createdAt: 1, _id: 1 });

export const StoryComment = model<StoryCommentFields>(
  "StoryComment",
  storyCommentSchema,
);

/** PRD §3.24: named circles on the store page; its cover is its first story. */
export type HighlightFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  title: string;
  storyIds: Types.ObjectId[];
  createdAt: Date;
};

export const MAX_HIGHLIGHTS = 20;
export const MAX_HIGHLIGHT_STORIES = 100;

const highlightSchema = new Schema<HighlightFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, minlength: 1, maxlength: 30 },
    storyIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
highlightSchema.index({ storeId: 1, createdAt: 1 });
highlightSchema.index({ storyIds: 1 });

export const Highlight = model<HighlightFields>("Highlight", highlightSchema);

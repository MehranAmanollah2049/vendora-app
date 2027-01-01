import { model, Schema, type Types } from "mongoose";

const VIEWS_KEPT_SECONDS = 7 * 24 * 60 * 60;

/** PRD §3.24: a signed-in person watched a story. */
export type StoryViewFields = {
  _id: Types.ObjectId;
  storyId: Types.ObjectId;
  userId: Types.ObjectId;
  at: Date;
  /** Drawn by the story generator, not watched: it fills the counts and the
   * viewers list but leaves the story unseen for that account, so a demo
   * buyer still gets a red ring for a new batch. A real view clears it. */
  drawn?: true;
};

const storyViewSchema = new Schema<StoryViewFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    at: { type: Date, required: true },
    drawn: { type: Boolean },
  },
  { versionKey: false },
);
storyViewSchema.index({ storyId: 1, userId: 1 }, { unique: true });
storyViewSchema.index({ storyId: 1, at: -1, _id: -1 });
storyViewSchema.index({ userId: 1, at: -1 });
storyViewSchema.index({ at: 1 }, { expireAfterSeconds: VIEWS_KEPT_SECONDS });

export const StoryView = model<StoryViewFields>("StoryView", storyViewSchema);

/** A guest's view (owner, 2027-01-01): once per story and browser, by the
 * browser's device id. It counts in `viewCount`; only accounts are listed. */
export type StoryGuestViewFields = {
  _id: Types.ObjectId;
  storyId: Types.ObjectId;
  device: string;
  at: Date;
};

const storyGuestViewSchema = new Schema<StoryGuestViewFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    device: { type: String, required: true },
    at: { type: Date, required: true },
  },
  { versionKey: false },
);
storyGuestViewSchema.index({ storyId: 1, device: 1 }, { unique: true });
storyGuestViewSchema.index(
  { at: 1 },
  { expireAfterSeconds: VIEWS_KEPT_SECONDS },
);

export const StoryGuestView = model<StoryGuestViewFields>(
  "StoryGuestView",
  storyGuestViewSchema,
);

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
  /** Set when its author changed the text. */
  editedAt?: Date | null;
  likeCount: number;
};

const storyCommentSchema = new Schema<StoryCommentFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    body: { type: String, required: true, minlength: 1, maxlength: 300 },
    parentId: { type: Schema.Types.ObjectId, default: null },
    deletedAt: { type: Date, default: null },
    editedAt: { type: Date, default: null },
    likeCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
// A story's, newest first (read backwards).
storyCommentSchema.index({ storyId: 1, createdAt: 1, _id: 1 });
// A comment's replies, oldest first.
storyCommentSchema.index({ parentId: 1, createdAt: 1, _id: 1 });

export const StoryComment = model<StoryCommentFields>(
  "StoryComment",
  storyCommentSchema,
);

/** A like on a comment: by a person (`user:<id>`) or, for guests, by their
 * browser's device id (`device:<id>`). */
export type StoryCommentLikeFields = {
  _id: Types.ObjectId;
  storyId: Types.ObjectId;
  commentId: Types.ObjectId;
  voter: string;
  createdAt: Date;
};

const storyCommentLikeSchema = new Schema<StoryCommentLikeFields>(
  {
    storyId: { type: Schema.Types.ObjectId, required: true },
    commentId: { type: Schema.Types.ObjectId, required: true },
    voter: { type: String, required: true, maxlength: 80 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
storyCommentLikeSchema.index({ commentId: 1, voter: 1 }, { unique: true });
storyCommentLikeSchema.index({ storyId: 1 });

export const StoryCommentLike = model<StoryCommentLikeFields>(
  "StoryCommentLike",
  storyCommentLikeSchema,
);

/** PRD §3.24: named circles on the store page; its cover is its first story. */
export type HighlightFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  title: string;
  storyIds: Types.ObjectId[];
  /** The story its ring shows; the first one when unset. */
  coverId?: Types.ObjectId | null;
  /** An image its ring shows instead (the store's logo, an upload). */
  coverImage?: string | null;
  createdAt: Date;
};

export const MAX_HIGHLIGHTS = 20;
export const MAX_HIGHLIGHT_STORIES = 100;

const highlightSchema = new Schema<HighlightFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, minlength: 1, maxlength: 30 },
    storyIds: { type: [Schema.Types.ObjectId], default: [] },
    coverId: { type: Schema.Types.ObjectId, default: null },
    coverImage: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
highlightSchema.index({ storeId: 1, createdAt: 1 });
highlightSchema.index({ storyIds: 1 });

export const Highlight = model<HighlightFields>("Highlight", highlightSchema);

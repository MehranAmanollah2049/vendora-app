import { model, Schema, type Types } from "mongoose";

export const STORY_KINDS = ["image", "video"] as const;
/** How a drawn story frames its product photo (the demo and generated
 * stories, PRD §4.26); a seller's own photo or video has none. */
export const STORY_STYLES = [
  "spotlight",
  "deal",
  "fresh",
  "pick",
  "few",
] as const;
export type StoryStyle = (typeof STORY_STYLES)[number];

export const STORY_HOURS = 24;
export const MAX_LIVE_STORIES = 30;

/** PRD §3.24. */
export type StoryFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  kind: (typeof STORY_KINDS)[number];
  /** Our upload's URL, or a product photo for a drawn story. */
  media: string;
  /** A video's 480p copy for slow connections (owner, 2027-01-01). */
  mediaLow?: string;
  durationMs?: number;
  caption?: string;
  productIds: Types.ObjectId[];
  style?: StoryStyle;
  /** Made by the story generator, not by the store. */
  auto?: boolean;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  /** Shop button presses, once per browser. */
  clickCount: number;
  /** A never-ending demo story seeded before 2026-12-30; the first tick
   * clears it (`endForeverStories`). */
  isDemo?: boolean;
  createdAt: Date;
  /** `null` only on those old demo stories. */
  expiresAt: Date | null;
};

const storySchema = new Schema<StoryFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    kind: { type: String, enum: STORY_KINDS, required: true },
    media: { type: String, required: true },
    mediaLow: String,
    durationMs: { type: Number, min: 1, max: 30_000 },
    caption: { type: String, maxlength: 200 },
    productIds: { type: [Schema.Types.ObjectId], default: [] },
    style: { type: String, enum: STORY_STYLES },
    auto: Boolean,
    likeCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
    viewCount: { type: Number, default: 0, min: 0 },
    clickCount: { type: Number, default: 0, min: 0 },
    isDemo: Boolean,
    createdAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null },
  },
  { versionKey: false },
);

storySchema.index({ storeId: 1, createdAt: 1 });
storySchema.index({ expiresAt: 1 });

export const Story = model<StoryFields>("Story", storySchema);

/** A file uploaded for a story, so a story can only use its own store's
 * uploads and deleting it deletes only what it uploaded. */
export type StoryUploadFields = {
  _id: Types.ObjectId;
  /** The storage key, `<uuid>.<webp|mp4|mov>`. */
  key: string;
  storeId: Types.ObjectId;
  createdAt: Date;
};

const storyUploadSchema = new Schema<StoryUploadFields>(
  {
    key: { type: String, required: true, unique: true },
    storeId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

export const StoryUpload = model<StoryUploadFields>(
  "StoryUpload",
  storyUploadSchema,
);

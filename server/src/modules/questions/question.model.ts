import { model, Schema, type Types } from "mongoose";

import type { PostTranslations } from "../reviews/post-translation.service.js";

export const POST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "hidden",
] as const;

/** PRD §3.16. */
export type QuestionFields = PostTranslations<{ body: string }> & {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  /** Approved ones. */
  answerCount: number;
  likes: number;
  dislikes: number;
  /** Only `approved` ones are public (PRD §4.15.1). */
  status: (typeof POST_STATUSES)[number];
  /** Why an admin rejected or hid it. */
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
};

const questionSchema = new Schema<QuestionFields>(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    body: { type: String, required: true },
    lang: String,
    translations: Schema.Types.Mixed,
    answerCount: { type: Number, default: 0, min: 0 },
    likes: { type: Number, default: 0, min: 0 },
    dislikes: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: POST_STATUSES, default: "pending" },
    reason: String,
  },
  { timestamps: true },
);

// A product's, the newest first.
questionSchema.index({ productId: 1, status: 1, createdAt: -1, _id: -1 });
// A person's own, the newest first.
questionSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export const Question = model<QuestionFields>("Question", questionSchema);

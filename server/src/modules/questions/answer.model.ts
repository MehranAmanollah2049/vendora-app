import { model, Schema, type Types } from "mongoose";

import type { PostTranslations } from "../reviews/post-translation.service.js";
import { POST_STATUSES, type QuestionFields } from "./question.model.js";

export const BADGES = ["admin", "seller", "buyer"] as const;

/** PRD §3.16. */
export type AnswerFields = PostTranslations<{ body: string }> & {
  _id: Types.ObjectId;
  questionId: Types.ObjectId;
  userId: Types.ObjectId;
  body: string;
  /** What its author was when it was written. */
  badge: (typeof BADGES)[number] | null;
  likes: number;
  dislikes: number;
  status: QuestionFields["status"];
  /** Why an admin rejected or hid it. */
  reason?: string;
  autoAt?: Date;
  /** Who decided last (an admin, or auto-process) and when (PRD §12.8). */
  decidedBy?: Types.ObjectId | "auto";
  decidedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const answerSchema = new Schema<AnswerFields>(
  {
    questionId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    body: { type: String, required: true },
    lang: String,
    translations: Schema.Types.Mixed,
    badge: { type: String, enum: [...BADGES, null], default: null },
    likes: { type: Number, default: 0, min: 0 },
    dislikes: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: POST_STATUSES, default: "pending" },
    reason: String,
    /** When auto-process moves it on (PRD §4.13). */
    autoAt: Date,
    decidedBy: Schema.Types.Mixed,
    decidedAt: Date,
  },
  { timestamps: true },
);

answerSchema.index({ questionId: 1, status: 1 });

// The admins' queue (PRD §12.8): one status, oldest or newest first.
answerSchema.index({ status: 1, createdAt: 1, _id: 1 });

export const Answer = model<AnswerFields>("Answer", answerSchema);

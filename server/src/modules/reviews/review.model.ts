import { model, Schema, type Types } from "mongoose";

import type { PostTranslations } from "./post-translation.service.js";

export const RECOMMENDS = ["yes", "unsure", "no"] as const;

/** PRD §3.16. */
export type ReviewFields = PostTranslations<{
  title: string;
  body: string;
  pros: string[];
  cons: string[];
}> & {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number;
  recommend?: (typeof RECOMMENDS)[number];
  title: string;
  pros: string[];
  cons: string[];
  body: string;
  /** Has received this product; then also where from, and which one. */
  isBuyer: boolean;
  storeId?: Types.ObjectId;
  variantLabel?: string;
  likes: number;
  dislikes: number;
  /** Only `approved` ones are public and count (PRD §4.15.1). */
  status: "pending" | "approved" | "rejected" | "hidden";
  /** Why an admin rejected or hid it. */
  reason?: string;
  autoAt?: Date;
  /** Who decided last (an admin, or auto-process) and when (PRD §12.8). */
  decidedBy?: Types.ObjectId | "auto";
  decidedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const reviewSchema = new Schema<ReviewFields>(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    recommend: { type: String, enum: RECOMMENDS },
    title: { type: String, required: true },
    pros: { type: [String], default: [] },
    cons: { type: [String], default: [] },
    body: { type: String, required: true },
    lang: String,
    translations: Schema.Types.Mixed,
    isBuyer: { type: Boolean, default: false },
    storeId: Schema.Types.ObjectId,
    variantLabel: String,
    likes: { type: Number, default: 0, min: 0 },
    dislikes: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "hidden"],
      default: "pending",
    },
    reason: String,
    /** When auto-process moves it on (PRD §4.13). */
    autoAt: Date,
    decidedBy: Schema.Types.Mixed,
    decidedAt: Date,
  },
  { timestamps: true },
);

reviewSchema.index({ productId: 1, userId: 1 }, { unique: true });
// A person's own, the newest first.
reviewSchema.index({ userId: 1, createdAt: -1, _id: -1 });
// A store's, the newest first.
reviewSchema.index({ storeId: 1, status: 1, createdAt: -1, _id: -1 });

// The admins' queue (PRD §12.8): one status, oldest or newest first.
reviewSchema.index({ status: 1, createdAt: 1, _id: 1 });

export const Review = model<ReviewFields>("Review", reviewSchema);

import { model, Schema, type Types } from "mongoose";

export const SUGGESTION_FIELDS = [
  "title",
  "description",
  "images",
  "specs",
] as const;
export type SuggestionField = (typeof SUGGESTION_FIELDS)[number];

/**
 * A seller's edit suggestion for a live product (PRD §3.9, §4.1.2). On
 * `title` and `description`, `text` is the new English text an approval
 * applies; on `images` and `specs` it's a note the admin applies by editing
 * the product (owner, 2026-12-23).
 */
export type SuggestionFields = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  storeId: Types.ObjectId;
  userId: Types.ObjectId;
  field: SuggestionField;
  text: string;
  status: "pending" | "approved" | "rejected";
  /** An admin's id, or `auto`. */
  decidedBy?: Types.ObjectId | "auto";
  reason?: string;
  autoAt?: Date;
  /** An approved title's or description's English text before it. */
  previous?: string;
  createdAt: Date;
  updatedAt: Date;
};

const suggestionSchema = new Schema<SuggestionFields>(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    storeId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    field: { type: String, enum: SUGGESTION_FIELDS, required: true },
    text: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    decidedBy: Schema.Types.Mixed,
    reason: String,
    /** When auto-process moves it on (PRD §4.13). */
    autoAt: Date,
    previous: String,
  },
  { timestamps: true },
);

suggestionSchema.index({ storeId: 1, createdAt: -1 });
suggestionSchema.index({ status: 1, createdAt: 1 });

export const Suggestion = model<SuggestionFields>(
  "ProductEditSuggestion",
  suggestionSchema,
);

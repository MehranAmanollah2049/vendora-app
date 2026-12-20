import { model, Schema, type Types } from "mongoose";

/** Questions and answers join with their own task (5D). */
export const VOTE_TARGETS = ["review"] as const;

/** A like or a dislike (PRD §3.16), counted in the post itself. */
export type VoteFields = {
  _id: Types.ObjectId;
  targetType: (typeof VOTE_TARGETS)[number];
  targetId: Types.ObjectId;
  userId: Types.ObjectId;
  value: 1 | -1;
};

const voteSchema = new Schema<VoteFields>({
  targetType: { type: String, enum: VOTE_TARGETS, required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  userId: { type: Schema.Types.ObjectId, required: true },
  value: { type: Number, enum: [1, -1], required: true },
});

voteSchema.index({ targetType: 1, targetId: 1, userId: 1 }, { unique: true });

export const Vote = model<VoteFields>("Vote", voteSchema);

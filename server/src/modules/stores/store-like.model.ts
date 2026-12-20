import { model, Schema, type Types } from "mongoose";

/** A social like (PRD §3.23): it counts in `Store.likes` and nothing else;
 * never a favorite. */
export type StoreLikeFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  userId: Types.ObjectId;
  createdAt: Date;
};

const storeLikeSchema = new Schema<StoreLikeFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

storeLikeSchema.index({ storeId: 1, userId: 1 }, { unique: true });
storeLikeSchema.index({ userId: 1 });

export const StoreLike = model<StoreLikeFields>("StoreLike", storeLikeSchema);

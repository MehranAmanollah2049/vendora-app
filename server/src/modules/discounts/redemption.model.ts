import { model, Schema, type Types } from "mongoose";

/** One use of a discount code (PRD §3.15), for as long as its order lives. */
type RedemptionFields = {
  _id: Types.ObjectId;
  codeId: Types.ObjectId;
  userId: Types.ObjectId;
  orderId: Types.ObjectId;
  amount: number;
  createdAt: Date;
};

const id = { type: Schema.Types.ObjectId, required: true };

const redemptionSchema = new Schema<RedemptionFields>(
  {
    codeId: id,
    userId: id,
    orderId: { ...id, unique: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

redemptionSchema.index({ codeId: 1, userId: 1 });

export const Redemption = model<RedemptionFields>(
  "Redemption",
  redemptionSchema,
);

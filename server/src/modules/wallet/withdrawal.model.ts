import { model, Schema, type Types } from "mongoose";

/** A seller's payout request (PRD §3.13, §4.24). Its amount leaves the
 * store's `available` when it is made; a reject returns it. Simulated: an
 * approved one moves nothing anywhere. */
export type WithdrawalFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  /** Cents. */
  amount: number;
  /** Fake, format-checked only. */
  bank: { holderName: string; iban: string };
  status: "pending" | "approved" | "rejected";
  decidedBy?: "auto" | Types.ObjectId;
  reason?: string;
  autoAt?: Date;
  /** The `Idempotency-Key` it was made with. */
  key: string;
  createdAt: Date;
  updatedAt: Date;
};

const withdrawalSchema = new Schema<WithdrawalFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    amount: { type: Number, required: true, min: 1 },
    bank: {
      holderName: { type: String, required: true },
      iban: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    decidedBy: Schema.Types.Mixed,
    reason: String,
    autoAt: Date,
    key: { type: String, required: true },
  },
  { timestamps: true },
);
withdrawalSchema.index({ storeId: 1, key: 1 }, { unique: true });
withdrawalSchema.index({ storeId: 1, _id: -1 });
// The admin queue (10M).
withdrawalSchema.index({ status: 1, _id: 1 });

export const Withdrawal = model<WithdrawalFields>(
  "Withdrawal",
  withdrawalSchema,
);

import { model, Schema, type Types } from "mongoose";

/** A wallet top-up paid on MockGateway (PRD §4.10). Its money reaches the
 * wallet once, through the ledger, when the payment succeeds. */
export type DepositFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** Cents. */
  amount: number;
  /** The `Idempotency-Key` it was made with. */
  key: string;
  intentId?: string;
  /** Where the card is paid. */
  url?: string;
  status: "pending" | "paid";
  paidAt?: Date;
  createdAt: Date;
};

const depositSchema = new Schema<DepositFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    amount: { type: Number, required: true, min: 1 },
    key: { type: String, required: true },
    intentId: String,
    url: String,
    status: { type: String, enum: ["pending", "paid"], default: "pending" },
    paidAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
depositSchema.index({ userId: 1, key: 1 }, { unique: true });
depositSchema.index({ intentId: 1 }, { sparse: true });

export const Deposit = model<DepositFields>("Deposit", depositSchema);

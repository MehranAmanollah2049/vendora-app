import { model, Schema, type Types } from "mongoose";

export const LEDGER_KINDS = [
  "deposit",
  "order_payment",
  "order_refund",
  "sale_pending",
  "sale_released",
  "sale_reversed",
  "commission",
  "shipping_fee",
  "platform_discount",
  "withdrawal",
  "withdrawal_reversed",
  "admin_adjustment",
] as const;

/** One movement of money (PRD §3.12). Never changed or deleted. */
export type LedgerEntryFields = {
  _id: Types.ObjectId;
  accountId: Types.ObjectId;
  bucket: "available" | "pending";
  /** Cents, signed. */
  amount: number;
  /** What the bucket held right after it. */
  balanceAfter: number;
  kind: (typeof LEDGER_KINDS)[number];
  ref: {
    orderId?: Types.ObjectId;
    shipmentId?: Types.ObjectId;
    withdrawalId?: Types.ObjectId;
    paymentIntentId?: string;
  };
  /** Why an admin adjusted it (`admin_adjustment`, PRD §4.25). */
  note?: string;
  at: Date;
};

const ledgerEntrySchema = new Schema<LedgerEntryFields>(
  {
    accountId: { type: Schema.Types.ObjectId, required: true },
    bucket: { type: String, enum: ["available", "pending"], required: true },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    kind: { type: String, enum: LEDGER_KINDS, required: true },
    ref: {
      orderId: Schema.Types.ObjectId,
      shipmentId: Schema.Types.ObjectId,
      withdrawalId: Schema.Types.ObjectId,
      paymentIntentId: String,
    },
    note: String,
    at: { type: Date, required: true },
  },
  // A deposit's `ref` can be empty.
  { minimize: false },
);

ledgerEntrySchema.index({ accountId: 1, _id: -1 });
// An order's page adds up what it refunded.
ledgerEntrySchema.index({ "ref.orderId": 1, kind: 1 }, { sparse: true });

export const LedgerEntry = model<LedgerEntryFields>(
  "LedgerEntry",
  ledgerEntrySchema,
);

import { model, Schema, type Types } from "mongoose";

import type { AddressFields } from "../addresses/address.types.js";

export const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "completed",
  "cancelled",
  "expired",
] as const;

/** One checkout (PRD §3.11). Money is cents. */
export type OrderFields = {
  _id: Types.ObjectId;
  number: string;
  userId: Types.ObjectId;
  /** As it was when ordering. */
  address: Pick<
    AddressFields,
    | "label"
    | "recipientName"
    | "phone"
    | "country"
    | "city"
    | "line1"
    | "line2"
    | "postalCode"
  >;
  /** The code used, at most one. */
  discount?: { codeId: Types.ObjectId; code: string; amount: number };
  totals: {
    itemsSubtotal: number;
    discount: number;
    shipping: number;
    total: number;
  };
  payment: {
    method: "wallet" | "gateway";
    intentId?: string;
    /** Where the card is paid. */
    url?: string;
    /** `processing`: the gateway still decides (PaymentIntent `pending`);
     * `failed`: the card was declined, and can be tried again. */
    status: "pending" | "processing" | "paid" | "failed" | "expired";
    paidAt?: Date;
  };
  status: (typeof ORDER_STATUSES)[number];
  /** Unpaid until then, it gives its stock back. */
  expiresAt: Date;
  /** The `Idempotency-Key` it was made with. */
  checkoutKey?: string;
  createdAt: Date;
  updatedAt: Date;
};

const cents = { type: Number, required: true, min: 0 };
const text = { type: String, required: true };

const orderSchema = new Schema<OrderFields>(
  {
    number: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    address: {
      label: text,
      recipientName: text,
      phone: text,
      country: text,
      city: text,
      line1: text,
      line2: String,
      postalCode: String,
    },
    discount: {
      type: new Schema(
        { codeId: Schema.Types.ObjectId, code: text, amount: cents },
        { _id: false },
      ),
    },
    totals: {
      itemsSubtotal: cents,
      discount: cents,
      shipping: cents,
      total: cents,
    },
    payment: {
      method: { type: String, enum: ["wallet", "gateway"], required: true },
      status: {
        type: String,
        enum: ["pending", "processing", "paid", "failed", "expired"],
        required: true,
      },
      intentId: String,
      url: String,
      paidAt: Date,
    },
    status: { type: String, enum: ORDER_STATUSES, required: true },
    expiresAt: { type: Date, required: true },
    checkoutKey: String,
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ "payment.intentId": 1 }, { sparse: true });
// A repeated checkout finds its order instead of making another.
orderSchema.index(
  { userId: 1, checkoutKey: 1 },
  {
    unique: true,
    partialFilterExpression: { checkoutKey: { $exists: true } },
  },
);

export const Order = model<OrderFields>("Order", orderSchema);

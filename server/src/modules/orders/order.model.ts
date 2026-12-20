import { model, Schema, type Types } from "mongoose";

import type { AddressFields } from "../addresses/address.types.js";

export const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "completed",
  "cancelled",
  "expired",
] as const;

/** One checkout (PRD §3.11). Money is cents. Checkout (7C) creates them; until
 * then only the demo seed does. */
export type OrderFields = {
  _id: Types.ObjectId;
  number: string;
  userId: Types.ObjectId;
  /** As it was when ordering. */
  address: Pick<
    AddressFields,
    "recipientName" | "phone" | "country" | "city" | "line1" | "line2"
  >;
  totals: {
    itemsSubtotal: number;
    discount: number;
    shipping: number;
    total: number;
  };
  payment: {
    method: "wallet" | "gateway";
    status: "pending" | "paid" | "failed" | "expired";
    paidAt?: Date;
  };
  status: (typeof ORDER_STATUSES)[number];
  expiresAt: Date;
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
      recipientName: text,
      phone: text,
      country: text,
      city: text,
      line1: text,
      line2: String,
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
        enum: ["pending", "paid", "failed", "expired"],
        required: true,
      },
      paidAt: Date,
    },
    status: { type: String, enum: ORDER_STATUSES, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });

export const Order = model<OrderFields>("Order", orderSchema);

import { model, Schema, type Types } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import type { L10n } from "../../lib/locale.js";

export const SHIPMENT_STATUSES = [
  "awaiting_payment",
  "paid",
  "checking",
  "sending",
  "delivered",
  "cancelled",
] as const;
type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/** What one store sends of an order (PRD §3.11). Money is cents. */
export type ShipmentFields = {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  storeId: Types.ObjectId;
  /** As they were when ordering. */
  items: {
    offerId: Types.ObjectId;
    productId: Types.ObjectId;
    variantId: Types.ObjectId;
    title: L10n;
    image: string;
    variantLabel: string;
    unitPrice: number;
    qty: number;
    /** Bought on the sale that started then: what counted in `saleSold`. */
    saleStartsAt?: Date;
  }[];
  subtotal: number;
  sellerDiscount: number;
  platformDiscount: number;
  shippingFee: number;
  commissionRate: number;
  commission: number;
  sellerNet: number;
  /** The last day it is promised for. */
  arriveBy: Date;
  status: ShipmentStatus;
  history: {
    status: ShipmentStatus;
    at: Date;
    by: "auto" | "buyer" | "seller";
    userId?: Types.ObjectId;
    note?: string;
  }[];
  /** When auto-process moves it on. */
  autoAt?: Date;
  tracking?: {
    number: string;
    carrier: string;
    setAt: Date;
    by: "auto" | "seller";
  };
  createdAt: Date;
  updatedAt: Date;
};

const id = { type: Schema.Types.ObjectId, required: true };
const cents = { type: Number, required: true, min: 0 };
const status = { type: String, enum: SHIPMENT_STATUSES, required: true };

const shipmentSchema = new Schema<ShipmentFields>(
  {
    orderId: id,
    storeId: id,
    items: [
      {
        _id: false,
        offerId: id,
        productId: id,
        variantId: id,
        title: { type: l10nSchema, required: true },
        image: { type: String, required: true },
        // Empty for a product without variants.
        variantLabel: { type: String, default: "" },
        unitPrice: cents,
        qty: { type: Number, required: true, min: 1 },
        saleStartsAt: Date,
      },
    ],
    subtotal: cents,
    sellerDiscount: cents,
    platformDiscount: cents,
    shippingFee: cents,
    commissionRate: { type: Number, required: true, min: 0 },
    commission: cents,
    sellerNet: cents,
    arriveBy: { type: Date, required: true },
    status,
    history: [
      {
        _id: false,
        status,
        at: { type: Date, required: true },
        by: {
          type: String,
          enum: ["auto", "buyer", "seller"],
          required: true,
        },
        userId: Schema.Types.ObjectId,
        note: String,
      },
    ],
    autoAt: Date,
    tracking: {
      type: new Schema(
        {
          number: { type: String, required: true },
          carrier: { type: String, required: true },
          setAt: { type: Date, required: true },
          by: { type: String, enum: ["auto", "seller"], required: true },
        },
        { _id: false },
      ),
    },
  },
  { timestamps: true },
);

shipmentSchema.index({ orderId: 1 });
shipmentSchema.index({ storeId: 1, status: 1, createdAt: -1 });

export const Shipment = model<ShipmentFields>("Shipment", shipmentSchema);

import { model, Schema, trusted, type Types } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import type { L10n } from "../../lib/locale.js";

export const OFFER_STATUSES = [
  "active",
  "paused",
  "pending",
  "suspended",
] as const;

/** PRD §3.8. */
export type OfferFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  productId: Types.ObjectId;
  variantId: Types.ObjectId;
  /** Cents. */
  price: number;
  salePrice?: number;
  saleStartsAt?: Date;
  saleEndsAt?: Date;
  /** Units orders took during this sale; a new sale starts at 0. */
  saleSold?: number;
  /** Demo sales only: starts again when it ends (`renewSales`). */
  saleRepeats?: boolean;
  stock: number;
  /** Held by unpaid orders; still part of `stock`. */
  reserved: number;
  warranty: { months: number; text?: L10n };
  shipsInDays: number;
  note?: L10n;
  /** `pending`: on a seller color an admin hasn't approved yet (PRD §4.2);
   * `suspended`: a live offer of a suspended store, `active` again when
   * the store is (10K). Buyers see only `active` offers. */
  status: (typeof OFFER_STATUSES)[number];
  createdAt: Date;
  updatedAt: Date;
};

const offerSchema = new Schema<OfferFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    productId: { type: Schema.Types.ObjectId, required: true },
    variantId: { type: Schema.Types.ObjectId, required: true },
    price: { type: Number, required: true, min: 1 },
    salePrice: Number,
    saleStartsAt: Date,
    saleEndsAt: Date,
    saleSold: Number,
    saleRepeats: Boolean,
    stock: { type: Number, required: true, min: 0 },
    reserved: { type: Number, default: 0, min: 0 },
    warranty: {
      months: { type: Number, default: 0 },
      text: l10nSchema,
    },
    shipsInDays: { type: Number, default: 0, min: 0, max: 30 },
    note: l10nSchema,
    status: { type: String, enum: OFFER_STATUSES, default: "active" },
  },
  { timestamps: true },
);

offerSchema.index({ storeId: 1, variantId: 1 }, { unique: true });
offerSchema.index({ productId: 1, status: 1 });
// My offers: a store's offers, newest first (PRD §12.7).
offerSchema.index({ storeId: 1, createdAt: -1, _id: -1 });

export const Offer = model<OfferFields>("Offer", offerSchema);

/** Units nobody holds (PRD §4.9): what everyone else can still buy. */
export const availableOf = (o: Pick<OfferFields, "stock" | "reserved">) =>
  Math.max(0, o.stock - o.reserved);

/** Filter: offers with at least `qty` units nobody holds. */
export const withAvailable = (qty = 1) => ({
  $expr: trusted({ $gte: [{ $subtract: ["$stock", "$reserved"] }, qty] }),
});

/** Aggregation: is `$$ROOT`'s sale running at `now`? */
export const onSaleAt = (now: Date) => ({
  $and: [
    { $gt: ["$salePrice", 0] },
    { $lte: ["$saleStartsAt", now] },
    { $gt: ["$saleEndsAt", now] },
  ],
});

/** Aggregation: the sale's percent off. Rounds halves up, as the product
 * cards do; `$round` doesn't. */
export const SALE_PERCENT = {
  $floor: {
    $add: [
      {
        $multiply: [
          100,
          { $divide: [{ $subtract: ["$price", "$salePrice"] }, "$price"] },
        ],
      },
      0.5,
    ],
  },
};

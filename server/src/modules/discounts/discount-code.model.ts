import { model, Schema, type Types } from "mongoose";

/** PRD §3.15. Money is cents. */
export type DiscountCodeFields = {
  _id: Types.ObjectId;
  code: string;
  /** `null`: the platform's own, paid for by the platform. */
  storeId: Types.ObjectId | null;
  type: "percent" | "fixed";
  /** Percent, or cents. */
  value: number;
  /** The most a percent code takes off. */
  maxDiscount?: number;
  /** Of the items it applies to. */
  minSubtotal: number;
  startsAt: Date;
  /** None: it never ends. */
  endsAt?: Date;
  totalLimit?: number;
  perUserLimit: number;
  /** Empty: everything. */
  scope: {
    categoryIds?: Types.ObjectId[];
    brandIds?: Types.ObjectId[];
    /** Only what Vendora sells itself. */
    platformOnly?: boolean;
  };
  usedCount: number;
  isActive: boolean;
  /** Set once by Announce (PRD §4.14.1): when it goes out, `startsAt` for a
   * code that starts later. */
  announcedAt?: Date;
  /** Who got it, counted when it went out; unset until then. */
  announcedTo?: number;
  createdAt: Date;
  updatedAt: Date;
};

const cents = { type: Number, min: 0 };

const discountCodeSchema = new Schema<DiscountCodeFields>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      match: /^[A-Z0-9-]{4,20}$/,
    },
    storeId: { type: Schema.Types.ObjectId, default: null },
    type: { type: String, enum: ["percent", "fixed"], required: true },
    value: { type: Number, required: true, min: 1 },
    maxDiscount: cents,
    minSubtotal: { ...cents, default: 0 },
    startsAt: { type: Date, required: true },
    endsAt: Date,
    totalLimit: Number,
    perUserLimit: { type: Number, default: 1 },
    scope: {
      categoryIds: { type: [Schema.Types.ObjectId], default: undefined },
      brandIds: { type: [Schema.Types.ObjectId], default: undefined },
      platformOnly: Boolean,
    },
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    announcedAt: Date,
    announcedTo: Number,
  },
  { timestamps: true, minimize: false },
);

// The seller panel's list, newest first.
discountCodeSchema.index({ storeId: 1, _id: -1 });

export const DiscountCode = model<DiscountCodeFields>(
  "DiscountCode",
  discountCodeSchema,
);

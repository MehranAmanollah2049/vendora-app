import { model, Schema, type Types } from "mongoose";

/** PRD §3.21. */
export type PricePointFields = {
  variantId: Types.ObjectId;
  productId: Types.ObjectId;
  /** "YYYY-MM-DD", in UTC. */
  day: string;
  /** Cents: the day's lowest. */
  minPrice: number;
  /** When `day` starts; the TTL runs on it. */
  date: Date;
};

// The longest range is 180 days back, and its first day is still whole.
const KEPT_SECONDS = 181 * 24 * 60 * 60;

const pricePointSchema = new Schema<PricePointFields>({
  variantId: { type: Schema.Types.ObjectId, required: true },
  productId: { type: Schema.Types.ObjectId, required: true },
  day: { type: String, required: true },
  minPrice: { type: Number, required: true },
  date: { type: Date, required: true },
});

pricePointSchema.index({ variantId: 1, day: 1 }, { unique: true });
pricePointSchema.index({ date: 1 }, { expireAfterSeconds: KEPT_SECONDS });

export const PricePoint = model<PricePointFields>(
  "PricePoint",
  pricePointSchema,
);

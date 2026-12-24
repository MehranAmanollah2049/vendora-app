import { model, Schema, type Types } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import type { L10n } from "../../lib/locale.js";

export const BUSINESS_TYPES = ["company", "individual"] as const;
export const RETURN_DAYS = [0, 7, 14, 30] as const;

/** PRD §3.5. */
export type StoreFields = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  /** None for Vendora itself. */
  ownerId: Types.ObjectId | null;
  isPlatform: boolean;
  logo?: string;
  description?: L10n;
  contact: { email: string; phone: string };
  /** `country` is ISO-2, `city` in English. */
  address: { country: string; city: string; line1: string };
  businessType: (typeof BUSINESS_TYPES)[number];
  status: "active" | "suspended";
  /** Why an admin suspended it; unset while active. */
  suspendedReason?: string;
  /** Cached, as `stats` and `likes`. */
  rating: { avg: number; count: number };
  stats: {
    salesCount: number;
    productCount: number;
    /** The median of its active offers. */
    shipsInDays: number;
    hasDeals: boolean;
  };
  likes: number;
  returnDays: (typeof RETURN_DAYS)[number];
  createdAt: Date;
  updatedAt: Date;
};

const storeSchema = new Schema<StoreFields>(
  {
    name: { type: String, required: true, minlength: 2, maxlength: 60 },
    slug: {
      type: String,
      required: true,
      unique: true,
      match: /^[a-z0-9]+(-[a-z0-9]+)*$/,
    },
    ownerId: { type: Schema.Types.ObjectId, default: null },
    isPlatform: { type: Boolean, default: false },
    logo: String,
    description: l10nSchema,
    contact: {
      email: { type: String, required: true },
      phone: { type: String, required: true },
    },
    address: {
      country: { type: String, required: true, match: /^[A-Z]{2}$/ },
      city: { type: String, required: true },
      line1: { type: String, required: true },
    },
    businessType: { type: String, enum: BUSINESS_TYPES, required: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    suspendedReason: String,
    rating: {
      avg: { type: Number, default: 0 },
      count: { type: Number, default: 0 },
    },
    stats: {
      salesCount: { type: Number, default: 0 },
      productCount: { type: Number, default: 0 },
      shipsInDays: { type: Number, default: 0 },
      hasDeals: { type: Boolean, default: false },
    },
    likes: { type: Number, default: 0, min: 0 },
    returnDays: { type: Number, enum: RETURN_DAYS, default: 14 },
  },
  { timestamps: true },
);

// Unique whatever the case.
storeSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export const Store = model<StoreFields>("Store", storeSchema);

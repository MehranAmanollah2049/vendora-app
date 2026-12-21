import type { Types } from "mongoose";

import type { L10n } from "../../lib/locale.js";

export const PRODUCT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "hidden",
  "merged",
] as const;

/** PRD §3.6. */
export type ProductFields = {
  _id: Types.ObjectId;
  title: L10n;
  slug: string;
  /** A leaf. */
  categoryId: Types.ObjectId;
  brandId?: Types.ObjectId | null;
  description: L10n;
  /** The first is the cover. */
  images: { url: string; alt?: string }[];
  specs: Record<string, string | number | boolean | string[]>;
  variantAxes: string[];
  status: (typeof PRODUCT_STATUSES)[number];
  createdBy: { userId: Types.ObjectId; storeId?: Types.ObjectId | null };
  rejectReason?: string;
  mergedInto?: Types.ObjectId;
  /** Cached (PRD §4.5). */
  stats: {
    ratingAvg: number;
    ratingCount: number;
    salesCount: number;
    sales30d: number;
    viewCount: number;
    minPrice: number | null;
    maxDiscountPct: number;
    inStock: boolean;
    sellerCount: number;
  };
  /** Written by AI from the approved reviews (PRD §4.15.2). */
  reviewSummary?: {
    text: L10n;
    /** What buyers like (up to 2) and their main complaint, in a few words;
     * missing in the summaries made before compare (PRD §12.12). */
    pros?: L10n[];
    con?: L10n | null;
    count: number;
    madeAt: Date;
  } | null;
  searchText: string;
  createdAt: Date;
  updatedAt: Date;
};

/** PRD §3.7. */
export type VariantFields = {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  attrs: Record<string, string>;
  sku: string;
  image?: number;
  createdAt: Date;
  updatedAt: Date;
};

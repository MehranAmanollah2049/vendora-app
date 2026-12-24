import { model, Schema, type Types } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import type { L10n } from "../../lib/locale.js";

export const BANNER_PLACEMENTS = ["home", "search"] as const;

/** A home hero slide or the search box promo (PRD §3.23). */
export type BannerFields = {
  _id: Types.ObjectId;
  placement: (typeof BANNER_PLACEMENTS)[number];
  /** An image per language; English is always there. */
  image: L10n;
  /** A path on the site, `/deals`. */
  link: string;
  title?: L10n;
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const bannerSchema = new Schema<BannerFields>(
  {
    placement: { type: String, enum: BANNER_PLACEMENTS, required: true },
    image: { type: l10nSchema, required: true },
    link: { type: String, required: true },
    title: l10nSchema,
    order: { type: Number, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
bannerSchema.index({ placement: 1, order: 1 });

export const Banner = model<BannerFields>("Banner", bannerSchema);

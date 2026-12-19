import { model, Schema } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import type { BrandFields } from "./category.types.js";

// PRD §3.4.
const brandSchema = new Schema<BrandFields>(
  {
    name: { type: l10nSchema, required: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      match: /^[a-z0-9]+(-[a-z0-9]+)*$/,
    },
    logo: String,
    description: l10nSchema,
    categoryIds: { type: [Schema.Types.ObjectId], default: [] },
    isActive: { type: Boolean, default: true },
    featuredOrder: Number,
  },
  { timestamps: true },
);

export const Brand = model<BrandFields>("Brand", brandSchema);

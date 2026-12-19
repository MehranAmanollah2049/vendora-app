import { model, Schema } from "mongoose";

import type { VariantFields } from "./product.types.js";

// PRD §3.7.
const variantSchema = new Schema<VariantFields>(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    // `{}` for a product without variant axes: keep it.
    attrs: { type: Schema.Types.Mixed, default: {} },
    sku: { type: String, required: true },
    image: Number,
  },
  { timestamps: true, minimize: false },
);

variantSchema.index({ productId: 1, attrs: 1 }, { unique: true });

export const Variant = model<VariantFields>("Variant", variantSchema);

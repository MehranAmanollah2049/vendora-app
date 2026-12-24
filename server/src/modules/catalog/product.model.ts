import { model, Schema } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import { PRODUCT_STATUSES, type ProductFields } from "./product.types.js";

const count = { type: Number, default: 0 };

// PRD §3.6.
const productSchema = new Schema<ProductFields>(
  {
    title: { type: l10nSchema, required: true },
    slug: { type: String, required: true, unique: true },
    categoryId: { type: Schema.Types.ObjectId, required: true },
    brandId: Schema.Types.ObjectId,
    description: { type: l10nSchema, required: true },
    images: [
      { _id: false, url: { type: String, required: true }, alt: String },
    ],
    specs: { type: Schema.Types.Mixed, default: {} },
    variantAxes: { type: [String], default: [] },
    colors: {
      type: [
        new Schema(
          {
            value: { type: String, required: true },
            label: { type: l10nSchema, required: true },
            hex: { type: String, required: true, match: /^#[0-9A-F]{6}$/ },
            status: {
              type: String,
              enum: ["pending", "approved"],
              default: "pending",
            },
            storeId: { type: Schema.Types.ObjectId, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    status: { type: String, enum: PRODUCT_STATUSES, default: "pending" },
    createdBy: {
      userId: { type: Schema.Types.ObjectId, required: true },
      storeId: { type: Schema.Types.ObjectId, default: null },
    },
    rejectReason: String,
    /** When auto-process moves it on (PRD §4.13). */
    autoAt: Date,
    mergedInto: Schema.Types.ObjectId,
    stats: {
      ratingAvg: count,
      ratingCount: count,
      salesCount: count,
      sales30d: count,
      viewCount: count,
      minPrice: { type: Number, default: null },
      maxDiscountPct: count,
      inStock: { type: Boolean, default: false },
      sellerCount: count,
    },
    reviewSummary: {
      type: new Schema(
        {
          text: l10nSchema,
          // No default: missing means "made before it had them".
          pros: { type: [l10nSchema], default: undefined },
          con: l10nSchema,
          count: Number,
          madeAt: Date,
        },
        { _id: false },
      ),
      default: null,
    },
    searchText: { type: String, default: "" },
  },
  { timestamps: true, minimize: false },
);

productSchema.index({ categoryId: 1, status: 1, "stats.minPrice": 1 });
productSchema.index({ brandId: 1 });
productSchema.index({ "specs.$**": 1 });
productSchema.index({ searchText: 1 });

export const Product = model<ProductFields>("Product", productSchema);

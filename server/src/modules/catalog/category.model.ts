import { model, Schema } from "mongoose";

import { l10nSchema } from "../../lib/l10n-schema.js";
import {
  ATTRIBUTE_TYPES,
  type AttributeDef,
  type CategoryFields,
} from "./category.types.js";

const attributeSchema = new Schema<AttributeDef>(
  {
    key: { type: String, required: true, match: /^[a-z][a-z0-9_]*$/ },
    name: { type: l10nSchema, required: true },
    group: { type: l10nSchema, required: true },
    type: { type: String, enum: ATTRIBUTE_TYPES, required: true },
    unit: String,
    min: Number,
    max: Number,
    options: {
      type: [
        new Schema(
          {
            value: { type: String, required: true },
            label: { type: l10nSchema, required: true },
            hex: { type: String, match: /^#[0-9A-F]{6}$/i },
          },
          { _id: false },
        ),
      ],
      default: undefined,
    },
    isRequired: { type: Boolean, default: false },
    isFilterable: { type: Boolean, default: false },
    isVariant: { type: Boolean, default: false },
    isIdentity: { type: Boolean, default: false },
    better: { type: String, enum: ["higher", "lower", null], default: null },
  },
  { _id: false },
);

// PRD §3.3.
const categorySchema = new Schema<CategoryFields>(
  {
    name: { type: l10nSchema, required: true },
    shortName: l10nSchema,
    slug: {
      type: String,
      required: true,
      unique: true,
      match: /^[a-z0-9]+(-[a-z0-9]+)*$/,
    },
    parentId: { type: Schema.Types.ObjectId, default: null },
    ancestors: { type: [Schema.Types.ObjectId], default: [] },
    icon: String,
    image: String,
    attributes: { type: [attributeSchema], default: [] },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// Subtree queries.
categorySchema.index({ ancestors: 1 });

export const Category = model<CategoryFields>("Category", categorySchema);

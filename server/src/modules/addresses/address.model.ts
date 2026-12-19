import { model, Schema } from "mongoose";

import type { AddressFields } from "./address.types.js";

// PRD §3.20.
const addressSchema = new Schema<AddressFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    label: { type: String, required: true },
    recipientName: { type: String, required: true },
    phone: { type: String, required: true, match: /^\+[1-9]\d{6,14}$/ },
    country: { type: String, required: true, match: /^[A-Z]{2}$/ },
    city: { type: String, required: true },
    line1: { type: String, required: true },
    line2: String,
    postalCode: String,
    location: {
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 },
    },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// One person's, the default first.
addressSchema.index({ userId: 1, isDefault: -1, _id: 1 });
// At most one default each.
addressSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } },
);

export const Address = model<AddressFields>("Address", addressSchema);

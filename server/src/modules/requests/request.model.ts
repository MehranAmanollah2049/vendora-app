import { model, Schema, type Types } from "mongoose";

import type { BUSINESS_TYPES } from "../stores/store.model.js";

export const REQUEST_TYPES = ["seller", "admin", "close_store"] as const;
export const REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;

/** The store a seller request asks for; it becomes the Store on approval. */
export type SellerPayload = {
  storeName: string;
  /** Made from the name, unique when sent (PRD §4.23). */
  storeSlug: string;
  description: string;
  businessType: (typeof BUSINESS_TYPES)[number];
  contact: { email: string; phone: string };
  /** `country` is ISO-2. */
  address: { country: string; city: string; line1: string };
};

/** PRD §3.14. */
export type RequestFields = {
  _id: Types.ObjectId;
  type: (typeof REQUEST_TYPES)[number];
  userId: Types.ObjectId;
  /** `{}` for an admin or close-store request. */
  payload: SellerPayload | Record<string, never>;
  status: (typeof REQUEST_STATUSES)[number];
  /** `"auto"` or the admin's id. */
  decidedBy?: "auto" | Types.ObjectId;
  decidedAt?: Date;
  /** Required on reject. */
  reason?: string;
  /** When auto-process approves it; only admins see it (PRD §4.13). */
  autoAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const requestSchema = new Schema<RequestFields>(
  {
    type: { type: String, enum: REQUEST_TYPES, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: REQUEST_STATUSES, default: "pending" },
    decidedBy: Schema.Types.Mixed,
    decidedAt: Date,
    reason: String,
    autoAt: Date,
  },
  // `minimize: false` keeps an admin request's `{}` payload.
  { timestamps: true, minimize: false },
);

// A person's latest of each type.
requestSchema.index({ userId: 1, type: 1, createdAt: -1 });
// At most one waiting per person and type.
requestSchema.index(
  { userId: 1, type: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } },
);
// The admin queue: one type and status, by date.
requestSchema.index({ type: 1, status: 1, createdAt: 1 });
// Store links already taken by waiting requests.
requestSchema.index(
  { "payload.storeSlug": 1 },
  { partialFilterExpression: { status: "pending", type: "seller" } },
);

export const Request = model<RequestFields>("Request", requestSchema);

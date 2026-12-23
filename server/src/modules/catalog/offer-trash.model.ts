import { model, Schema, type Types } from "mongoose";

import type { OfferFields } from "./offer.model.js";

/** A deleted offer, kept a short while so the seller can undo the delete
 * (PRD §7.3): the offer as it was, under its own id. */
export type OfferTrashFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  offer: OfferFields;
  deletedAt: Date;
};

/** How long Undo works. */
export const TRASH_SECONDS = 10 * 60;

const offerTrashSchema = new Schema<OfferTrashFields>({
  storeId: { type: Schema.Types.ObjectId, required: true },
  offer: { type: Schema.Types.Mixed, required: true },
  deletedAt: { type: Date, required: true },
});

// MongoDB drops them on its own after `TRASH_SECONDS` (within a minute).
offerTrashSchema.index({ deletedAt: 1 }, { expireAfterSeconds: TRASH_SECONDS });

export const OfferTrash = model<OfferTrashFields>(
  "OfferTrash",
  offerTrashSchema,
);

import { model, Schema } from "mongoose";

import { RUNTIME_COLLECTIONS } from "../../db/collections.js";
import type { CartFields } from "./cart.types.js";

// PRD §3.10.
const cartSchema = new Schema<CartFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    items: [
      {
        _id: false,
        offerId: { type: Schema.Types.ObjectId, required: true },
        qty: { type: Number, required: true, min: 1, max: 10 },
        price: { type: Number, required: true, min: 0 },
      },
    ],
    version: { type: Number, default: 0 },
  },
  { collection: RUNTIME_COLLECTIONS.carts, timestamps: true },
);

export const Cart = model<CartFields>("Cart", cartSchema);

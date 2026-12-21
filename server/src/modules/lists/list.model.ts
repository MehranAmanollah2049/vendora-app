import { model, Schema } from "mongoose";

import type { FavoriteListFields } from "./list.types.js";

// PRD §3.17.
const favoriteListSchema = new Schema<FavoriteListFields>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, minlength: 1, maxlength: 40 },
    isDefault: { type: Boolean, required: true },
    items: {
      type: [
        {
          _id: false,
          productId: { type: Schema.Types.ObjectId, required: true },
          addedAt: { type: Date, required: true },
          offerIds: { type: [Schema.Types.ObjectId], default: undefined },
          fromCart: Boolean,
        },
      ],
      validate: (items: unknown[]) => items.length <= 200,
    },
  },
  { timestamps: true },
);

favoriteListSchema.index({ userId: 1, createdAt: 1 });
// One Favorites per person.
favoriteListSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } },
);

export const FavoriteList = model<FavoriteListFields>(
  "FavoriteList",
  favoriteListSchema,
);

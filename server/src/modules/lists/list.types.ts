import type { Types } from "mongoose";

/** PRD §3.17. */
export type FavoriteListFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  isDefault: boolean;
  items: {
    productId: Types.ObjectId;
    addedAt: Date;
    /** Favorites only: the offers "Save for later" took out of the cart. */
    offerIds?: Types.ObjectId[];
    /** That is also how the product got here: it leaves with the last one. */
    fromCart?: boolean;
  }[];
  createdAt: Date;
  updatedAt: Date;
};

/** One of `GET /lists` (PRD §7.3). */
export type PublicList = {
  id: string;
  name: string;
  isDefault: boolean;
  /** Newest first. The hearts come from these. */
  productIds: string[];
  /** Photos of the newest products still on sale, at most 4. */
  previews: string[];
};

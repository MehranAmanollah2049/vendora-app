// Written from PRD §7.3.
import type { ProductCardData } from "~/modules/products/types";

export type FavoriteList = {
  id: string;
  name: string;
  isDefault: boolean;
  /** Newest first. */
  productIds: string[];
  /** Up to 4 product photos, newest first. */
  previews: string[];
};

/** One of `GET /lists/:id/items`: a product card. */
export type ListItem = ProductCardData;

import type { Types } from "mongoose";

import type { PublicProductCard } from "../catalog/product-card.types.js";

/** PRD §3.18. */
export type VisitFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  productId: Types.ObjectId;
  visitedAt: Date;
};

/** One of `GET /visits` (PRD §7.3). */
export type PublicVisit = PublicProductCard & { visitedAt: string };

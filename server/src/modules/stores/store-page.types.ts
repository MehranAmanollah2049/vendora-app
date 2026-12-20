import type { PublicStoreCard } from "./store-card.types.js";
import type { StoreFields } from "./store.model.js";

/** `GET /stores/:slug` (PRD §7.3), in one language. */
export type PublicStoreDetail = PublicStoreCard &
  Pick<StoreFields, "businessType" | "returnDays"> & {
    /** Since when it sells here. */
    createdAt: string;
    /** The median of its offers. */
    shipsInDays: number;
  };

export type PublicStoreLike = { slug: string; likes: number };

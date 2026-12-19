import type { PublicProductCard } from "../catalog/product-card.types.js";

export type PublicBanner = {
  id: string;
  title: string | null;
  image: string;
  /** A path in the client, without the locale. */
  link: string;
};

export type PublicCategoryTile = {
  slug: string;
  /** Short, for a tile. */
  name: string;
  image: string;
};

/** `GET /home` (PRD §7.3), in one language. */
export type PublicHome = {
  banners: PublicBanner[];
  categories: (PublicCategoryTile & { productCount: number })[];
  departments: {
    slug: string;
    name: string;
    /** Always 4; one with the department's own slug stands for all of it. */
    tiles: PublicCategoryTile[];
  }[];
  /** `soldPct`: how much of the sale's stock is gone, 0–99. */
  deals: (PublicProductCard & { saleEndsAt: string; soldPct: number })[];
  /** Cents; `null` when shipping is never free (PRD §3.22). */
  freeShippingOver: number | null;
};

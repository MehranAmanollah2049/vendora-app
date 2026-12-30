import type {
  PublicDealCard,
  PublicProductCard,
} from "../catalog/product-card.types.js";
import type { PublicStoreCard } from "../stores/store-card.types.js";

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
  deals: PublicDealCard[];
  /** When the first of all the flash deals ends, also one not in `deals`. */
  dealsEndAt: string | null;
  brands: { slug: string; name: string; logo: string | null }[];
  /** The whole shop (`category: null`), then the first main categories;
   * always 5 products each. */
  bestSellers: {
    category: { slug: string; name: string } | null;
    products: PublicProductCard[];
  }[];
  stores: PublicStoreCard[];
  /** Cents; `null` when shipping is never free (PRD §3.22). */
  freeShippingOver: number | null;
};

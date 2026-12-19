// Written from PRD §7.3, already in the page's language.
import type { ProductCardData } from "~/modules/products/types";

export type Banner = {
  id: string;
  title: string | null;
  image: string;
  link: string;
};

export type CategoryTile = { slug: string; name: string; image: string };

export type FeaturedCategory = CategoryTile & { productCount: number };

export type Department = {
  slug: string;
  name: string;
  /** Always 4; one with the department's own slug stands for all of it. */
  tiles: CategoryTile[];
};

export type Deal = ProductCardData & {
  saleEndsAt: string;
  /** How much of the sale's stock is gone, 0–99. */
  soldPct: number;
};

export type Home = {
  banners: Banner[];
  categories: FeaturedCategory[];
  departments: Department[];
  deals: Deal[];
  /** Cents; `null` when shipping is never free. */
  freeShippingOver: number | null;
};

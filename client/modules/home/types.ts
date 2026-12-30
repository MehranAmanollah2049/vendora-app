// Written from PRD §7.3, already in the page's language.
import type { ProductCardData } from "~/modules/products/types";
import type { StoreCardData } from "~/modules/stores/types";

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

export type Deal = ProductCardData &
  Required<Pick<ProductCardData, "saleEndsAt" | "soldPct">>;

export type FeaturedBrand = { slug: string; name: string; logo: string | null };

export type BestSellers = {
  /** `null`: the whole shop. */
  category: { slug: string; name: string } | null;
  /** Always 5. */
  products: ProductCardData[];
};

export type Home = {
  banners: Banner[];
  categories: FeaturedCategory[];
  departments: Department[];
  deals: Deal[];
  /** When the first of all the flash deals ends, also one not in `deals`. */
  dealsEndAt: string | null;
  brands: FeaturedBrand[];
  bestSellers: BestSellers[];
  stores: StoreCardData[];
  /** Cents; `null` when shipping is never free. */
  freeShippingOver: number | null;
};

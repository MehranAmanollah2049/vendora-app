/** The `Brand` shape of `GET /brands` (PRD §7.3), in one language. */
export type PublicBrand = {
  slug: string;
  name: string;
  logo: string | null;
  /** Where it stands in the A–Z; `#` for a name that starts with a digit. */
  letter: string;
  /** Approved products with an active offer. */
  productCount: number;
  storeCount: number;
  /** Photos of its 3 best-selling products, the most sold first. */
  topImages: string[];
  hasDeals: boolean;
  /** The main categories it sells in, the best selling first. */
  departments: { slug: string; name: string }[];
  /** The leaves it sells in, the best selling first. */
  categories: {
    slug: string;
    name: string;
    shortName: string;
    icon: string | null;
    productCount: number;
  }[];
};

export type PublicBrandIndex = {
  /** A to Z. */
  brands: PublicBrand[];
  /** Slugs of the most sold in the last 30 days. */
  top: string[];
};

export type PublicBrandDetail = PublicBrand & {
  description: string | null;
  /** Over the ratings of all its products. */
  rating: { avg: number; count: number };
  /** Products whose card shows a sale now. */
  dealCount: number;
};

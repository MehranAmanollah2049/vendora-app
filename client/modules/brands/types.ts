// Written from PRD §7.3, already in the page's language.
export type Brand = {
  slug: string;
  name: string;
  /** Its one-color logo on a transparent square. */
  logo: string | null;
  /** Where it stands in the A–Z. */
  letter: string;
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

export type BrandIndex = {
  /** A to Z. */
  brands: Brand[];
  /** Slugs of the most sold this month, at most 8. */
  top: string[];
};

export type BrandDetail = Brand & {
  description: string | null;
  rating: { avg: number; count: number };
  /** Products on sale now. */
  dealCount: number;
};

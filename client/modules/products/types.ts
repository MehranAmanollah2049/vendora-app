// Written from PRD §7.3, already in the page's language.
export type ProductCardData = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: { slug: string; name: string } | null;
  /** Its leaf. Missing in pages cached before compare (5F). */
  category?: { slug: string; name: string };
  rating: { avg: number; count: number };
  /** Colors in stock: the first 4, and how many more. */
  colors: { options: { label: string; hex: string }[]; more: number };
  /** Cents. */
  price: number;
  oldPrice: number | null;
  discountPct: number;
  stock: number;
  /** Flash deals only. */
  saleEndsAt?: string;
  /** Flash deals only: how much of the sale's stock is gone, 0–99. */
  soldPct?: number;
};

/** All the flash deals, whatever the filters. */
export type DealsSummary = {
  total: number;
  maxDiscountPct: number;
  /** When the first of them ends; `null` without any. */
  nextEndsAt: string | null;
};

/** `meta` of `GET /products` and `GET /deals`. */
export type ProductListMeta = {
  /** `null` on the last page. */
  nextCursor: string | null;
  total: number;
  /** On the first page. */
  facets?: Facets;
  /** `GET /deals` only. */
  deals?: DealsSummary;
};

/** Every count follows all the filters except the facet's own. */
export type Facets = {
  category: {
    /** From the top down to the level shown; empty at the top. */
    path: { slug: string; name: string; count: number }[];
    /** On a leaf: itself and its siblings. */
    options: CategoryOption[];
  };
  brands: { slug: string; name: string; count: number }[];
  /** Cents; `null` when nothing is in stock. */
  price: { min: number; max: number } | null;
  attributes: AttributeFacet[];
  /** Products per step. */
  rating: Record<string, number>;
  discount: Record<string, number>;
  sellers: {
    slug: string;
    name: string;
    isPlatform: boolean;
    count: number;
  }[];
  inStock: number;
  shipsWithin: number;
  warranty: number;
};

export type CategoryOption = {
  slug: string;
  name: string;
  icon: string | null;
  count: number;
  hasChildren: boolean;
};

export type AttributeFacet = { key: string; name: string } & (
  | {
      type: "select" | "multiselect" | "color";
      options: {
        value: string;
        label: string;
        hex: string | null;
        count: number;
      }[];
    }
  | { type: "number"; unit: string | null; min: number; max: number }
  | { type: "boolean"; count: number }
);

/** One seller's offer on the product page. */
export type ProductOffer = {
  id: string;
  /** Cents, as `oldPrice`, which is `null` when it isn't on sale. */
  price: number;
  oldPrice: number | null;
  discountPct: number;
  /** While on sale. */
  saleEndsAt: string | null;
  flashDeal: boolean;
  /** While on sale: how much of its stock is gone, 0–99. */
  soldPct: number | null;
  stock: number;
  /** 0: none. */
  warrantyMonths: number;
  shipsInDays: number;
  note: string | null;
  store: {
    slug: string;
    name: string;
    isPlatform: boolean;
    logo: string | null;
    rating: { avg: number; count: number };
    salesCount: number;
    /** 0: no returns. */
    returnDays: number;
  };
};

export type ProductVariant = {
  id: string;
  /** Axis key → option value. */
  attrs: Record<string, string>;
  /** Its photo's place in `images`. */
  image: number | null;
  /** In stock, the buy-box one first. */
  offers: ProductOffer[];
};

export type ProductSpec = { key: string; name: string } & (
  | { type: "number"; value: number; unit: string | null }
  | { type: "boolean"; value: boolean }
  | { type: "text"; values: string[] }
);

/** `GET /products/:idOrSlug`. */
export type ProductDetail = {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  description: string;
  images: string[];
  brand: { slug: string; name: string } | null;
  /** From the top down to its own. */
  categories: { slug: string; name: string }[];
  rating: { avg: number; count: number };
  /** Public questions. */
  questionCount: number;
  /** Written by AI from `count` approved reviews (PRD §4.15.2). */
  reviewSummary: { text: string; count: number } | null;
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    options: { value: string; label: string; hex: string | null }[];
  }[];
  variants: ProductVariant[];
  specGroups: { name: string; specs: ProductSpec[] }[];
  /** When the first of the running sales ends; `null` without any. */
  nextSaleEnd: string | null;
};

/** `GET /products/compare`. */
export type Comparison = {
  category: { slug: string; name: string };
  products: ComparedProduct[];
  /** The attributes at least one of them has. */
  groups: {
    name: string;
    attributes: {
      key: string;
      name: string;
      better: "higher" | "lower" | null;
    }[];
  }[];
};
export type ComparedProduct = ProductCardData & {
  /** The offer behind `price`; none when it is sold out. */
  offerId: string | null;
  sales30d: number;
  sellerCount: number;
  /** By attribute key, the filled-in ones only. */
  specs: Record<string, ProductSpec>;
  /** What buyers love (up to 2) and their main complaint. */
  pros: string[];
  con: string | null;
};

/** `GET /products/:id/price-history`: a variant's lowest price, the oldest
 * day first. It ends with today, unless the variant is sold out. */
export type PricePoint = {
  /** "2026-12-20", in UTC. */
  day: string;
  /** Cents. */
  price: number;
};

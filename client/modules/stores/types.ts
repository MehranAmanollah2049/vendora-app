// Written from PRD §7.3, already in the page's language.
export type StoreCardData = {
  slug: string;
  name: string;
  /** Vendora itself. */
  isPlatform: boolean;
  logo: string | null;
  description: string | null;
  city: string;
  country: string;
  rating: { avg: number; count: number };
  salesCount: number;
  productCount: number;
  likes: number;
};

/** `meta` of `GET /stores`. */
export type StoreListMeta = {
  /** `null` on the last page. */
  nextCursor: string | null;
  total: number;
  /** On the first page. */
  facets?: StoreFacets;
};

/** Every count follows all the filters except the facet's own. */
export type StoreFacets = {
  categories: { slug: string; name: string; count: number }[];
  countries: { code: string; name: string; count: number }[];
  /** Stores per step. */
  rating: Record<string, number>;
  type: Record<"official" | "company" | "individual", number>;
  deals: number;
  fast1d: number;
};

/** `GET /stores/:slug`. */
export type StoreDetail = StoreCardData & {
  businessType: "company" | "individual";
  /** Since when it sells here (ISO). */
  createdAt: string;
  shipsInDays: number;
  /** 0: no returns. */
  returnDays: number;
};

/** The store's likes as of the person's own like, or its end. */
export type StoreLike = { slug: string; likes: number; liked: boolean };

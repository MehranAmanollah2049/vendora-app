/** One seller's offer on the product page (PRD §4.3), in one language. */
export type PublicOffer = {
  id: string;
  /** The price now, in cents. */
  price: number;
  /** Without the sale; `null` when it isn't on sale. */
  oldPrice: number | null;
  discountPct: number;
  /** While on sale. */
  saleEndsAt: string | null;
  /** On a sale that ends within 7 days (PRD §12.11). */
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

export type PublicSpec = { key: string; name: string } & (
  | { type: "number"; value: number; unit: string | null }
  | { type: "boolean"; value: boolean }
  | { type: "text"; values: string[] }
);

/** `GET /products/:idOrSlug` (PRD §7.3), in one language. */
export type PublicProductDetail = {
  id: string;
  slug: string;
  title: string;
  /** The same in English. */
  titleEn: string;
  description: string;
  /** The English one, when `description` is a translation of it. */
  original: { lang: string; description: string } | null;
  images: string[];
  brand: { slug: string; name: string } | null;
  /** From the top down to its own. */
  categories: { slug: string; name: string }[];
  rating: { avg: number; count: number };
  questionCount: number;
  /** PRD §4.15.2; `null` until one is made. */
  reviewSummary: { text: string; count: number } | null;
  /** What its variants differ in, in picker order. */
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    options: { value: string; label: string; hex: string | null }[];
  }[];
  variants: {
    id: string;
    attrs: Record<string, string>;
    /** Its photo's place in `images`. */
    image: number | null;
    /** In stock, the buy-box one first. */
    offers: PublicOffer[];
  }[];
  specGroups: { name: string; specs: PublicSpec[] }[];
  /** The same in English; `null` for an English page. */
  specGroupsEn: PublicProductDetail["specGroups"] | null;
  /** When the first of the running sales ends; `null` without any. */
  nextSaleEnd: string | null;
};

/** The oldest first. Prices in cents, days in UTC. */
export type PublicPriceHistory = {
  points: { day: string; price: number }[];
};

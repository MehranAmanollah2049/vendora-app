// Written from PRD §7.3 (Seller). Money is integer cents.

export type SellerSummary = {
  store: {
    id: string;
    name: string;
    slug: string;
    logo: string | null;
    status: "active" | "suspended";
    rating: { avg: number; count: number };
    createdAt: string;
  };
  balance: { available: number; pending: number };
  badges: { shipments: number; offers: number };
};

export const DASHBOARD_DAYS = [7, 30] as const;
export type DashboardDays = (typeof DASHBOARD_DAYS)[number];

export type SellerShipmentStatus =
  | "awaiting_payment"
  | "paid"
  | "checking"
  | "sending"
  | "delivered"
  | "cancelled";

export type SellerDashboard = {
  days: DashboardDays;
  kpis: {
    sales: number;
    previousSales: number;
    net: number;
    pending: number;
    activeShipments: number;
    orders: number;
    rating: { avg: number; count: number };
  };
  /** One per UTC day, oldest first. */
  chart: { date: string; sales: number; orders: number }[];
  lowStock: {
    offerId: string;
    title: string;
    image: string | null;
    variant: { label: string; hex: string | null };
    stock: number;
  }[];
  latest: {
    id: string;
    orderNumber: string;
    title: string;
    image: string;
    itemCount: number;
    status: SellerShipmentStatus;
    sellerNet: number;
    createdAt: string;
  }[];
  checklist: { storePage: boolean; code: boolean } | null;
};

/** What a "sell this" hit and the picked product's head show. */
export type ProductHead = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  category: string;
  sellerCount: number;
  /** The lowest price now; `null` when nobody has it in stock. */
  fromPrice: number | null;
};

/** `GET /seller/catalog?q&category`. */
export type CatalogHit = ProductHead & {
  variantCount: number;
  /** Variants the store has an offer on. */
  mineCount: number;
};

export type SellerOfferStatus = "active" | "paused" | "pending";

export type SellAxis = {
  key: string;
  name: string;
  type: "color" | "select";
  /** `pending`: a seller color in review. */
  options: {
    value: string;
    label: string;
    hex: string | null;
    pending: boolean;
  }[];
};

export type SellVariant = {
  id: string;
  attrs: Record<string, string>;
  label: string;
  hex: string | null;
  pending: boolean;
  offer: {
    id: string;
    price: number;
    stock: number;
    status: SellerOfferStatus;
  } | null;
};

/** `GET /seller/catalog/:id`. */
export type SellProduct = ProductHead & {
  axes: SellAxis[];
  variants: SellVariant[];
};

/** `POST /seller/products/:id/variants`. */
export type NewVariant = {
  attrs: Record<string, string>;
  color?: { name: string; hex: string };
};

/** One of `POST /seller/offers`'s `offers`. */
export type NewOffer = {
  variantId: string;
  price: number;
  salePrice?: number;
  saleEndsAt?: string;
  stock: number;
  warrantyMonths: number;
  shipsInDays: number;
  note?: string;
};

type FormOption = { value: string; label: string; hex: string | null };

/** `GET /seller/categories/:slug`: what the new product wizard asks for a
 * leaf category. */
export type CategoryForm = {
  slug: string;
  /** Names from the top category down to this leaf. */
  path: string[];
  specs: {
    key: string;
    name: string;
    type: "text" | "number" | "select" | "multiselect" | "boolean";
    unit: string | null;
    min: number | null;
    max: number | null;
    options: FormOption[];
    required: boolean;
  }[];
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    options: FormOption[];
  }[];
  brands: { slug: string; name: string }[];
};

export type L10nText = { en: string; fa?: string; ar?: string; ckb?: string };

/** `POST /seller/products`. */
export type NewProduct = {
  category: string;
  brand: string;
  title: L10nText;
  description: L10nText;
  images: string[];
  specs: Record<string, string | number | boolean | string[]>;
  colors: { name: string; hex: string }[];
  variants: (Omit<NewOffer, "variantId"> & {
    /** A new color goes by its name. */
    attrs: Record<string, string>;
  })[];
  different?: boolean;
};

export type SubmittedProduct = { id: string; slug: string; status: "pending" };

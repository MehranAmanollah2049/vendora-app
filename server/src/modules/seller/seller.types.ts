import type { OfferFields } from "../catalog/offer.model.js";
import type { SHIPMENT_STATUSES } from "../orders/shipment.model.js";

/** `GET /seller/summary` (PRD §7.3): what every seller page's frame shows. */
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
  /** Cents. */
  balance: { available: number; pending: number };
  /** Sidebar count badges. */
  badges: { shipments: number; offers: number };
};

/** `GET /seller/dashboard?days=7|30` (PRD §7.3). Money is cents. */
export type SellerDashboard = {
  days: 7 | 30;
  kpis: {
    sales: number;
    /** Of the `days` before, for the change. */
    previousSales: number;
    net: number;
    pending: number;
    activeShipments: number;
    orders: number;
    rating: { avg: number; count: number };
  };
  /** One per day, oldest first; `date` is `YYYY-MM-DD` (UTC). */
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
    status: (typeof SHIPMENT_STATUSES)[number];
    sellerNet: number;
    createdAt: string;
  }[];
  /** "Get your store ready", while the store has no offers and no sales. */
  checklist: { storePage: boolean; code: boolean } | null;
};

/** What a "sell this" hit and the picked product's head show (PRD §7.3). */
type ProductHead = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  /** The leaf's name. */
  category: string;
  sellerCount: number;
  /** Cents, the lowest price now; `null` when nobody has it in stock. */
  fromPrice: number | null;
};

/** `GET /seller/catalog?q&category`. */
export type CatalogHit = ProductHead & {
  variantCount: number;
  /** Variants this store has an offer on. */
  mineCount: number;
};

/** `GET /seller/catalog/:id`. */
export type SellProduct = ProductHead & {
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    /** `pending`: a seller color an admin hasn't approved yet. */
    options: {
      value: string;
      label: string;
      hex: string | null;
      pending: boolean;
    }[];
  }[];
  variants: {
    id: string;
    attrs: Record<string, string>;
    label: string;
    hex: string | null;
    pending: boolean;
    /** This store's; `stock` is what nobody holds. */
    offer: {
      id: string;
      price: number;
      stock: number;
      status: OfferFields["status"];
    } | null;
  }[];
};

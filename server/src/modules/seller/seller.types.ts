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

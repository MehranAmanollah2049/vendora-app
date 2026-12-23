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

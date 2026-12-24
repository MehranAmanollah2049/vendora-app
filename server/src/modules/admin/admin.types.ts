/** A waiting queue (PRD §4.13): how many, and since when the oldest waits. */
export type Queue = { count: number; oldest: string | null };

/** `GET /admin/summary`: the panel frame on every admin page. */
export type AdminSummary = {
  autoProcess: { enabled: boolean; intervalSec: number };
  waiting: Record<
    "requests" | "products" | "suggestions" | "moderation" | "withdrawals",
    Queue
  >;
};

/** `GET /admin/dashboard` (PRD §12.8, §4.25). Money is cents. */
export type AdminDashboard = {
  days: 7 | 30;
  commissionRate: number;
  kpis: {
    gmv: number;
    previousGmv: number;
    revenue: number;
    commissions: number;
    orders: number;
    newUsers: number;
    newSellers: number;
  };
  chart: { date: string; sales: number; orders: number }[];
  revenue: {
    commissions: number;
    vendoraSales: number;
    shipping: number;
    platformDiscounts: number;
  };
  topStores: {
    id: string;
    name: string;
    slug: string;
    logo: string | null;
    isPlatform: boolean;
    status: "active" | "suspended";
    sales: number;
    commission: number;
  }[];
};

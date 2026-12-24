// Written from PRD §7.3 (Admin). Money is integer cents.
import type { DashboardDays } from "~/modules/seller/types";

/** How many wait, and since when the oldest (ISO) waits. */
export type Queue = { count: number; oldest: string | null };

export const QUEUES = [
  "requests",
  "products",
  "suggestions",
  "moderation",
  "withdrawals",
] as const;
export type QueueKey = (typeof QUEUES)[number];

export type AdminSummary = {
  autoProcess: { enabled: boolean; intervalSec: number };
  waiting: Record<QueueKey, Queue>;
};

export type AdminDashboard = {
  days: DashboardDays;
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
  /** One per UTC day, oldest first. */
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

// Written from PRD §7.3 (Admin). Money is integer cents.
import type { OrderDetail, PaymentMethod } from "~/modules/orders/types";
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

/** The payment pill an order shows, and its filter. */
export const ORDER_PAYMENTS = [
  "paid",
  "pending",
  "expired",
  "refunded",
] as const;

export const SHIPMENT_STATUSES = [
  "awaiting_payment",
  "paid",
  "checking",
  "sending",
  "delivered",
  "cancelled",
] as const;

export const ORDER_VIEWS = ["orders", "shipments"] as const;
export type OrderView = (typeof ORDER_VIEWS)[number];

type Person = { name: string; avatarUrl: string | null; city: string };

/** `GET /admin/orders` rows. */
export type AdminOrderRow = {
  id: string;
  number: string;
  createdAt: string;
  status: OrderDetail["status"];
  paymentMethod: PaymentMethod;
  buyer: Person;
  stores: { name: string; logo: string | null }[];
  total: number;
};

/** `GET /admin/shipments` rows. */
export type AdminShipmentRow = {
  id: string;
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: OrderDetail["shipments"][number]["status"];
  store: {
    id: string;
    name: string;
    logo: string | null;
    isPlatform: boolean;
    owner: string | null;
  };
  buyer: Person;
  subtotal: number;
};

export type AdminOrdersMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<OrderView, number>;
  /** Shipments only: every store, for the filter. */
  stores?: { id: string; name: string }[];
};

/** `GET /admin/orders/:id`: the buyer's order and what Vendora earns. */
export type AdminOrder = Omit<OrderDetail, "paymentUrl" | "shipments"> & {
  buyer: { name: string; avatarUrl: string | null };
  commission: number;
  shipments: (OrderDetail["shipments"][number] & {
    store: { id: string };
    commission: number;
  })[];
};

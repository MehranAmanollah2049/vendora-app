import type { OrderFields } from "../orders/order.model.js";
import type { OrderDetail } from "../orders/order.types.js";
import type { ShipmentFields } from "../orders/shipment.model.js";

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

/** The Orders / Shipments tab counts. */
export type OrderCounts = { orders: number; shipments: number };

/** One row of `GET /admin/orders` (PRD §7.3). Money is cents. */
export type AdminOrderRow = {
  id: string;
  number: string;
  createdAt: string;
  status: OrderFields["status"];
  paymentMethod: OrderFields["payment"]["method"];
  buyer: { name: string; avatarUrl: string | null; city: string };
  stores: { name: string; logo: string | null }[];
  total: number;
};

/** One row of `GET /admin/shipments` (PRD §7.3). */
export type AdminShipmentRow = {
  id: string;
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: ShipmentFields["status"];
  store: {
    id: string;
    name: string;
    logo: string | null;
    isPlatform: boolean;
    owner: string | null;
  };
  buyer: { name: string; avatarUrl: string | null; city: string };
  subtotal: number;
};

/** `GET /admin/orders/:id`: the buyer's order and what Vendora earns. */
export type AdminOrder = Omit<OrderDetail, "paymentUrl" | "shipments"> & {
  buyer: { name: string; avatarUrl: string | null };
  commission: number;
  shipments: (OrderDetail["shipments"][number] & { commission: number })[];
};

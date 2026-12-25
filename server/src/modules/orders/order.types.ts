import type { OrderFields } from "./order.model.js";
import type { OrderTab } from "./order.schemas.js";
import type { ShipmentFields } from "./shipment.model.js";

/** What `POST /checkout` answers with (PRD §7.3). */
export type PublicOrder = {
  id: string;
  number: string;
  status: OrderFields["status"];
  /** Cents. */
  total: number;
  /** Until then its items are held. */
  expiresAt: string;
  /** A card payment that waits: `processing` (the gateway still decides) or
   * `failed` (declined, can be tried again). */
  paymentStatus: OrderFields["payment"]["status"];
};

export type CheckoutResult = {
  order: PublicOrder;
  /** Where a card is paid; none once the order is paid or over. */
  paymentUrl?: string;
};

/** What `GET /orders/:id` answers with (PRD §7.3), in one language. */
export type OrderDetail = PublicOrder & {
  paymentMethod: OrderFields["payment"]["method"];
  paidAt: string | null;
  createdAt: string;
  address: OrderFields["address"];
  totals: OrderFields["totals"];
  /** The code on it, if any. */
  discountCode: string | null;
  /** Cents gone back to the wallet from it. */
  refunded: number;
  shipments: {
    id: string;
    store: {
      id: string;
      name: string;
      isPlatform: boolean;
      logo: string | null;
    };
    /** The last day it is promised for. */
    arriveBy: string;
    status: ShipmentFields["status"];
    /** Each status it reached, oldest first. */
    history: { status: ShipmentFields["status"]; at: string; by: string }[];
    /** Once it is sent. */
    tracking: { number: string; carrier: string } | null;
    shippingFee: number;
    /** What the buyer paid for it, and gets back if it is cancelled. */
    paid: number;
    items: {
      title: string;
      image: string;
      qty: number;
      variantLabel: string;
      unitPrice: number;
      product: { id: string; slug: string };
    }[];
  }[];
  /** Where a card is paid while it is waited for. */
  paymentUrl?: string;
};

/** One order of `GET /me/active-orders` (PRD §7.3), in one language. */
export type ActiveOrder = {
  id: string;
  number: string;
  createdAt: string;
  shipments: {
    id: string;
    store: { name: string };
    status: "paid" | "checking" | "sending" | "delivered" | "cancelled";
    /** When it reached that status. */
    since: string;
    /** The first item, and how many there are. */
    item: { title: string; image: string };
    itemCount: number;
    /** While it is on its way. */
    trackingNumber: string | null;
  }[];
};

/** One order of `GET /me/orders` (PRD §7.3), in one language. */
export type OrderCard = PublicOrder & {
  createdAt: string;
  paymentMethod: OrderFields["payment"]["method"];
  paidAt: string | null;
  shipments: {
    id: string;
    store: { name: string };
    status: ShipmentFields["status"];
    /** When it reached that status. */
    since: string;
  }[];
  /** The first few, for the thumbnails. */
  items: {
    title: string;
    image: string;
    qty: number;
    product: { id: string; slug: string };
  }[];
};

/** What `GET /me/orders` answers with besides its page: the tabs' counts. */
export type OrderCounts = Record<OrderTab, number>;

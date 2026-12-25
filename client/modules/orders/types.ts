// Written from PRD §7.3. Money is cents.

/** What a code takes off the cart as it is now. */
export type Discount = {
  code: string;
  amount: number;
  type: "percent" | "fixed";
  /** Percent, or cents. */
  value: number;
  /** The most a percent code takes off. */
  maxDiscount: number | null;
  /** Units it applies to. */
  itemCount: number;
  /** The one store it is for. */
  storeName: string | null;
};

export type PaymentMethod = "wallet" | "gateway";

export type CheckoutInput = {
  addressId: string;
  paymentMethod: PaymentMethod;
  /** The lines and the total as the buyer sees them. */
  items: { offerId: string; qty: number; price: number }[];
  total: number;
  discountCode?: string;
};

export type CheckoutResult = {
  order: {
    id: string;
    number: string;
    status: "pending_payment" | "paid" | "completed" | "cancelled" | "expired";
    total: number;
    expiresAt: string;
    /** A card payment that waits: `processing` (the gateway still decides:
     * 3D Secure, processing, authorised) or `failed` (declined, can be
     * tried again). */
    paymentStatus: "pending" | "processing" | "paid" | "failed" | "expired";
  };
  /** Where a card is paid. */
  paymentUrl?: string;
};

export type Order = CheckoutResult["order"];

/** `GET /orders/:id`, in one language. */
export type OrderDetail = Order & {
  paymentMethod: PaymentMethod;
  paidAt: string | null;
  createdAt: string;
  address: {
    label: string;
    recipientName: string;
    city: string;
    line1: string;
    line2?: string;
    phone: string;
    postalCode?: string;
    country: string;
  };
  totals: {
    itemsSubtotal: number;
    discount: number;
    shipping: number;
    total: number;
  };
  /** The code on it, if any. */
  discountCode: string | null;
  /** Gone back to the wallet from it. */
  refunded: number;
  shipments: {
    id: string;
    store: { name: string; isPlatform: boolean; logo: string | null };
    /** The promised day. */
    arriveBy: string;
    status: ShipmentStatus | "awaiting_payment";
    /** Each status it reached, oldest first. */
    history: {
      status: ShipmentStatus | "awaiting_payment";
      at: string;
      by: "auto" | "buyer" | "seller";
    }[];
    /** Once it is sent. */
    tracking: { number: string; carrier: string } | null;
    shippingFee: number;
    /** What was paid for it, and comes back if it is cancelled. */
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

/** Why the buyer cancels a shipment. */
export const CANCEL_REASONS = [
  "changed_mind",
  "better_price",
  "by_mistake",
  "too_slow",
  "other",
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

export type ShipmentStatus =
  "paid" | "checking" | "sending" | "delivered" | "cancelled";

/** `GET /me/active-orders`: a paid order and where each shipment is. */
export type ActiveOrder = {
  id: string;
  number: string;
  createdAt: string;
  shipments: {
    id: string;
    store: { name: string };
    status: ShipmentStatus;
    /** When it got there. */
    since: string;
    item: { title: string; image: string };
    itemCount: number;
    trackingNumber: string | null;
  }[];
};

export const ORDER_TABS = [
  "active",
  "unpaid",
  "delivered",
  "cancelled",
] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

/** One order of `GET /me/orders`, in one language. */
export type OrderCard = Order & {
  createdAt: string;
  paymentMethod: PaymentMethod;
  paidAt: string | null;
  shipments: {
    id: string;
    store: { name: string };
    status: ShipmentStatus | "awaiting_payment";
    /** When it got there. */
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

/** `GET /me/orders`' `meta`: the page and every tab's count. */
export type OrdersMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<OrderTab, number>;
};

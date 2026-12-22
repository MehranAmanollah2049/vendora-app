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
  };
  /** Where a card is paid. */
  paymentUrl?: string;
};

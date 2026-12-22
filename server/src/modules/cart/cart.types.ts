import type { Types } from "mongoose";

/** One line as stored (PRD §3.10); guests keep the same in localStorage. */
export type CartItem = {
  offerId: Types.ObjectId;
  qty: number;
  /** The unit price when it was added, in cents. */
  price: number;
};

export type CartFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  items: CartItem[];
  /** Goes up on every change, so two at once can't undo each other. */
  version: number;
  createdAt: Date;
  updatedAt: Date;
};

type CartProduct = {
  offerId: string;
  product: { id: string; slug: string; title: string; image: string | null };
  variant: {
    id: string;
    /** "Black · 256 GB"; empty for a product without variants. */
    label: string;
    hex: string | null;
  };
  /** The unit price now, in cents. */
  price: number;
  /** Without the sale; `null` when it isn't on sale. */
  oldPrice: number | null;
  discountPct: number;
  /** Units left; 0 when it can't be bought any more. */
  stock: number;
};

export type PublicCartLine = CartProduct & {
  /** Already capped by what is left. */
  qty: number;
  /** The most of it one order can have. */
  max: number;
  /** Fewer are left than were asked for. */
  lowered: boolean;
  /** The unit price when it was added, when it has changed since. */
  priceWas: number | null;
  /** 0: none. */
  warrantyMonths: number;
};

/** `GET /cart` (PRD §7.3), in one language. Money is cents. Lines that can't
 * be bought any more (`stock: 0`) count nowhere. */
export type PublicCart = {
  /** One per store. */
  shipments: {
    store: {
      slug: string;
      name: string;
      isPlatform: boolean;
      logo: string | null;
    };
    /** Of the lines that count, as the two below. */
    subtotal: number;
    /** 0: free. */
    shippingFee: number;
    shipsInDays: number;
    lines: PublicCartLine[];
  }[];
  totals: {
    itemCount: number;
    /** Before the sales. */
    items: number;
    discount: number;
    shipping: number;
    total: number;
  };
  /** A shipment ships free from here; `null`: never. */
  freeShippingOver: number | null;
  /** Saved for later, the newest first; empty for guests. */
  saved: CartProduct[];
};

/** `POST /cart/discount`: what a code takes off the cart as it is now. */
export type PublicDiscount = {
  code: string;
  /** Cents, already limited by `maxDiscount`. */
  amount: number;
  type: "percent" | "fixed";
  /** Percent, or cents. */
  value: number;
  /** The most a percent code takes off; `null`: no limit. */
  maxDiscount: number | null;
  /** Units it applies to. */
  itemCount: number;
  /** The one store it is for; `null`: any. */
  storeName: string | null;
};

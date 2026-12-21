// Written from PRD §7.3, already in the page's language. Money is cents.
type CartProduct = {
  offerId: string;
  product: { id: string; slug: string; title: string; image: string | null };
  variant: {
    id: string;
    /** "Black · 256 GB"; empty for a product without variants. */
    label: string;
    hex: string | null;
  };
  price: number;
  /** `null` when it isn't on sale. */
  oldPrice: number | null;
  discountPct: number;
  /** 0: it can't be bought any more. */
  stock: number;
};
export type SavedLine = CartProduct;

export type CartLine = CartProduct & {
  qty: number;
  /** The most of it one order can have. */
  max: number;
  /** Fewer are left than were asked for. */
  lowered: boolean;
  /** Its price when it was added, when that has changed. */
  priceWas: number | null;
  /** 0: none. */
  warrantyMonths: number;
};

export type CartShipment = {
  store: {
    slug: string;
    name: string;
    isPlatform: boolean;
    logo: string | null;
  };
  /** Of the lines in stock, as the two below. */
  subtotal: number;
  shippingFee: number;
  shipsInDays: number;
  lines: CartLine[];
};

/** `GET /cart`. Lines out of stock count in no total. */
export type Cart = {
  shipments: CartShipment[];
  totals: {
    itemCount: number;
    /** Before the sales. */
    items: number;
    discount: number;
    shipping: number;
    total: number;
  };
  freeShippingOver: number | null;
  /** Saved for later, the newest first. */
  saved: SavedLine[];
};

/** A line of a guest's cart, on this device. */
export type GuestItem = {
  offerId: string;
  qty: number;
  /** When it was added. */
  price: number;
};

import type { L10n } from "../../lib/locale.js";
import type { OfferFields } from "../catalog/offer.model.js";
import type { PublicAnswer } from "../questions/question.types.js";
import type { POST_STATUSES } from "../questions/question.model.js";
import type { PostProduct, PublicReview } from "../reviews/review.types.js";
import type { SHIPMENT_STATUSES } from "../orders/shipment.model.js";
import type { LedgerEntryFields } from "../wallet/ledger-entry.model.js";
import type { StoreFields } from "../stores/store.model.js";
import type { WithdrawalFields } from "../wallet/withdrawal.model.js";

/** `GET /seller/summary` (PRD §7.3): what every seller page's frame shows. */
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
  /** Cents. */
  balance: { available: number; pending: number };
  /** Sidebar count badges; `products`: submissions and suggestions in
   * review. */
  badges: { shipments: number; offers: number; products: number };
};

/** `GET /seller/dashboard?days=7|30` (PRD §7.3). Money is cents. */
export type SellerDashboard = {
  days: 7 | 30;
  kpis: {
    sales: number;
    /** Of the `days` before, for the change. */
    previousSales: number;
    net: number;
    pending: number;
    activeShipments: number;
    orders: number;
    rating: { avg: number; count: number };
  };
  /** One per day, oldest first; `date` is `YYYY-MM-DD` (UTC). */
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
    status: (typeof SHIPMENT_STATUSES)[number];
    sellerNet: number;
    createdAt: string;
  }[];
  /** "Get your store ready", while the store has no offers and no sales. */
  checklist: { storePage: boolean; code: boolean } | null;
};

/** What a "sell this" hit and the picked product's head show (PRD §7.3). */
export type ProductHead = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  /** The leaf's name. */
  category: string;
  sellerCount: number;
  /** Cents, the lowest price now; `null` when nobody has it in stock. */
  fromPrice: number | null;
};

/** `GET /seller/catalog?q&category`. */
export type CatalogHit = ProductHead & {
  variantCount: number;
  /** Variants this store has an offer on. */
  mineCount: number;
};

/** `GET /seller/catalog/:id`. */
export type SellProduct = ProductHead & {
  /** The English text "Suggest an edit" starts from (PRD §4.1.2). */
  english: { title: string; description: string };
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    /** `pending`: a seller color an admin hasn't approved yet. */
    options: {
      value: string;
      label: string;
      hex: string | null;
      pending: boolean;
    }[];
  }[];
  variants: {
    id: string;
    attrs: Record<string, string>;
    label: string;
    hex: string | null;
    pending: boolean;
    /** This store's; `stock` is what nobody holds. */
    offer: {
      id: string;
      price: number;
      stock: number;
      status: OfferFields["status"];
    } | null;
  }[];
};

type FormOption = { value: string; label: string; hex: string | null };

/** `GET /seller/categories/:slug`: what the new product wizard asks for a
 * leaf (PRD §12.7). */
export type CategoryForm = {
  slug: string;
  /** Names from the top category down to this leaf. */
  path: string[];
  /** Non-variant attributes. `min`/`max` bound a number. */
  specs: {
    key: string;
    name: string;
    type: "text" | "number" | "select" | "multiselect" | "boolean";
    unit: string | null;
    min: number | null;
    max: number | null;
    options: FormOption[];
    required: boolean;
  }[];
  /** Variant axes: each variant takes one option of every axis. */
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    options: FormOption[];
  }[];
  brands: { slug: string; name: string }[];
};

/** A row of My offers (PRD §7.3). Money is cents. */
export type SellerOffer = {
  id: string;
  product: { id: string; slug: string; title: string; image: string | null };
  variant: { label: string; hex: string | null };
  price: number;
  /** Only while a sale runs. */
  salePrice: number | null;
  saleEndsAt: string | null;
  /** Units the store has; `reserved` of them are held by unpaid orders. */
  stock: number;
  reserved: number;
  warrantyMonths: number;
  shipsInDays: number;
  note: string | null;
  status: OfferFields["status"];
};

export type OfferCounts = Record<
  "all" | "active" | "paused" | "low" | "out",
  number
>;

/** A row of My products → Submissions (PRD §7.3). */
export type Submission = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  category: string;
  status: "pending" | "approved" | "rejected" | "hidden" | "merged";
  /** Set on `rejected`. */
  reason: string | null;
  /** The store's active offers on it. */
  offerCount: number;
  createdAt: string;
};

/** `GET /seller/products/:id`: a submission as the wizard edits it, in the
 * `POST /seller/products` body's shape. */
export type EditableSubmission = {
  id: string;
  status: Submission["status"];
  reason: string | null;
  category: string;
  brand: string | null;
  title: Record<string, string>;
  description: Record<string, string>;
  images: string[];
  /** Each color's photo, by the color as `variants[].attrs.color` names it. */
  colorImages: Record<string, string>;
  specs: Record<string, string | number | boolean | string[]>;
  /** The submission's own new colors; a variant names one by `name`. */
  colors: { name: string; hex: string }[];
  variants: {
    attrs: Record<string, string>;
    price: number;
    stock: number;
    warrantyMonths: number;
    shipsInDays: number;
  }[];
};

/** A row of My products → Edit suggestions. */
export type SellerSuggestion = {
  id: string;
  product: { id: string; slug: string; title: string; image: string | null };
  field: "title" | "description" | "images" | "specs";
  text: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  createdAt: string;
};

export type ProductTabCounts = { submissions: number; suggestions: number };

type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/** `GET /seller/shipments` (PRD §7.3). Money is cents. */
export type SellerShipmentRow = {
  id: string;
  orderNumber: string;
  paidAt: string;
  buyer: { name: string; city: string };
  status: ShipmentStatus;
  subtotal: number;
  sellerNet: number;
  /** The first 3. */
  items: { title: string; image: string; qty: number }[];
};
export type ShipmentCounts = {
  active: number;
  delivered: number;
  cancelled: number;
};

/** `GET /seller/shipments/:id`. */
export type SellerShipment = Omit<SellerShipmentRow, "items"> & {
  history: { status: ShipmentStatus; at: string; by: string }[];
  /** Set by the seller (or auto-process) once there is one. */
  tracking: { number: string; carrier: string } | null;
  items: {
    title: string;
    image: string;
    variantLabel: string;
    qty: number;
    unitPrice: number;
  }[];
  sellerDiscount: number;
  /** The store's own code the buyer used, if any. */
  code: string | null;
  /** What the buyer gets back if it is cancelled. */
  refund: number;
  /** 0.05 = 5%. */
  commissionRate: number;
  commission: number;
};

/** `GET /seller/earnings` (PRD §4.24). Money is cents. */
export type SellerEarnings = {
  available: number;
  pending: number;
  /** Released sales plus what is still pending. */
  lifetimeNet: number;
  /** On delivered sales. */
  commissionPaid: number;
  commissionRate: number;
  /** The last withdrawal's, to prefill the next. */
  bank: { holderName: string; iban: string } | null;
};

/** A row of `GET /seller/earnings/ledger`. */
export type SellerLedgerEntry = {
  id: string;
  kind: LedgerEntryFields["kind"];
  bucket: LedgerEntryFields["bucket"];
  /** Signed. */
  amount: number;
  balanceAfter: number;
  at: Date;
  order: { id: string; number: string } | null;
  /** The withdrawal's bank, on `withdrawal` / `withdrawal_reversed`. */
  ibanLast4: string | null;
};

/** A row of `GET /seller/withdrawals`. */
export type SellerWithdrawal = {
  id: string;
  amount: number;
  ibanLast4: string;
  status: WithdrawalFields["status"];
  /** On `rejected`. */
  reason: string | null;
  createdAt: Date;
};

/** A row of `GET /seller/discount-codes` (PRD §7.3). */
export type SellerCode = {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: Date;
  /** `null`: it never ends. */
  endsAt: Date | null;
  totalLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  /** Cents taken off so far, by the orders that still hold a use. */
  given: number;
  isActive: boolean;
  status: "active" | "paused" | "scheduled" | "expired" | "used_up";
  scope: {
    categories: { id: string; name: string }[];
    brands: { id: string; name: string }[];
  };
  /** `count` is `null` until it goes out (a code that starts later). */
  announcement: { at: Date; count: number | null } | null;
};

/** `meta.stats` of the codes list: uses in the last 30 days, cents taken
 * off so far, codes active now. */
export type CodeStats = { redemptions: number; given: number; active: number };

/** An option of `GET /seller/discount-codes/scope`. */
export type CodeScopeOption = {
  id: string;
  name: string;
  productCount: number;
};

/** `GET /seller/reviews` (PRD §7.3): an approved review of a product the
 * store sells. */
export type SellerReview = Omit<PublicReview, "store"> & {
  product: PostProduct;
};

/** An answer under a seller's question: a public one, or the store's own in
 * any status. */
export type SellerAnswer = PublicAnswer & {
  status: (typeof POST_STATUSES)[number];
  /** Why an admin rejected or hid it. */
  reason: string | null;
  /** Written by the store. */
  mine: boolean;
};

/** `GET /seller/questions` (PRD §7.3). */
export type SellerQuestion = {
  id: string;
  body: string;
  original: PublicAnswer["original"];
  /** "Omar F." */
  author: string;
  authorPhoto: string | null;
  likes: number;
  dislikes: number;
  createdAt: string;
  product: PostProduct;
  answers: SellerAnswer[];
  /** The store has a published answer; one in review still counts as unanswered. */
  answered: boolean;
};

/** Beside either list: both tabs' counts and the product dropdown. */
export type SellerPostsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: { unanswered: number; reviews: number };
  products: { id: string; title: string }[];
};

/** `GET|PATCH /seller/store` (PRD §7.3): the store page's editable fields,
 * `description` in every language. */
export type StoreSettings = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  description: L10n | null;
  businessType: StoreFields["businessType"];
  returnDays: StoreFields["returnDays"];
  contact: StoreFields["contact"];
  address: StoreFields["address"];
};

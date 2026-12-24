// Written from PRD §7.3 (Seller). Money is integer cents.
import type { Answer } from "~/modules/questions/types";
import type {
  Original,
  PostProduct,
  PostStatus,
  ProductReview,
} from "~/modules/reviews/types";

import type { L10nValue } from "~/components/l10n-field";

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
  balance: { available: number; pending: number };
  /** `products`: submissions and suggestions in review. */
  badges: { shipments: number; offers: number; products: number };
};

export const DASHBOARD_DAYS = [7, 30] as const;
export type DashboardDays = (typeof DASHBOARD_DAYS)[number];

export type SellerShipmentStatus =
  | "awaiting_payment"
  | "paid"
  | "checking"
  | "sending"
  | "delivered"
  | "cancelled";

export type SellerDashboard = {
  days: DashboardDays;
  kpis: {
    sales: number;
    previousSales: number;
    net: number;
    pending: number;
    activeShipments: number;
    orders: number;
    rating: { avg: number; count: number };
  };
  /** One per UTC day, oldest first. */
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
    status: SellerShipmentStatus;
    sellerNet: number;
    createdAt: string;
  }[];
  checklist: { storePage: boolean; code: boolean } | null;
};

/** What a "sell this" hit and the picked product's head show. */
export type ProductHead = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  category: string;
  sellerCount: number;
  /** The lowest price now; `null` when nobody has it in stock. */
  fromPrice: number | null;
};

/** `GET /seller/catalog?q&category`. */
export type CatalogHit = ProductHead & {
  variantCount: number;
  /** Variants the store has an offer on. */
  mineCount: number;
};

/** `suspended`: held while the store is (10K). */
export type SellerOfferStatus = "active" | "paused" | "pending" | "suspended";

export type SellAxis = {
  key: string;
  name: string;
  type: "color" | "select";
  /** `pending`: a seller color in review. */
  options: {
    value: string;
    label: string;
    hex: string | null;
    pending: boolean;
  }[];
};

export type SellVariant = {
  id: string;
  attrs: Record<string, string>;
  label: string;
  hex: string | null;
  pending: boolean;
  offer: {
    id: string;
    price: number;
    stock: number;
    status: SellerOfferStatus;
  } | null;
};

/** `GET /seller/catalog/:id`. */
export type SellProduct = ProductHead & {
  /** The English text "Suggest an edit" starts from. */
  english: { title: string; description: string };
  axes: SellAxis[];
  variants: SellVariant[];
};

/** `POST /seller/products/:id/variants`. */
export type NewVariant = {
  attrs: Record<string, string>;
  color?: { name: string; hex: string };
  /** The color's photo, when no variant has its color yet (PRD §4.1.1). */
  image?: string;
};

/** One of `POST /seller/offers`'s `offers`. */
export type NewOffer = {
  variantId: string;
  price: number;
  salePrice?: number;
  saleEndsAt?: string;
  stock: number;
  warrantyMonths: number;
  shipsInDays: number;
  note?: string;
};

type FormOption = { value: string; label: string; hex: string | null };

/** `GET /seller/categories/:slug`: what the new product wizard asks for a
 * leaf category. */
export type CategoryForm = {
  slug: string;
  /** Names from the top category down to this leaf. */
  path: string[];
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
  axes: {
    key: string;
    name: string;
    type: "color" | "select";
    options: FormOption[];
  }[];
  brands: { slug: string; name: string }[];
};

export type L10nText = { en: string; fa?: string; ar?: string; ckb?: string };

/** `POST /seller/products`. */
export type NewProduct = {
  category: string;
  brand: string;
  title: L10nText;
  description: L10nText;
  images: string[];
  specs: Record<string, string | number | boolean | string[]>;
  colors: { name: string; hex: string }[];
  /** A photo per color the variants use, by the color as `attrs.color`
   * names it (PRD §4.1.1). */
  colorImages: Record<string, string>;
  variants: (Omit<NewOffer, "variantId"> & {
    /** A new color goes by its name. */
    attrs: Record<string, string>;
  })[];
  different?: boolean;
};

/** An admin's product is `approved` at once. */
export type SubmittedProduct = {
  id: string;
  slug: string;
  status: "pending" | "approved";
};

export const OFFER_TABS = ["all", "active", "paused", "low", "out"] as const;
export type OfferTab = (typeof OFFER_TABS)[number];

/** A row of My offers. `salePrice`/`saleEndsAt` only while a sale runs;
 * `reserved` of `stock` are held by unpaid orders. */
export type SellerOffer = {
  id: string;
  product: { id: string; slug: string; title: string; image: string | null };
  variant: { label: string; hex: string | null };
  price: number;
  salePrice: number | null;
  saleEndsAt: string | null;
  stock: number;
  reserved: number;
  warrantyMonths: number;
  shipsInDays: number;
  note: string | null;
  status: SellerOfferStatus;
};

export type OffersMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<OfferTab, number>;
};

export type OfferPatch = Partial<{
  price: number;
  salePrice: number | null;
  saleEndsAt: string;
  stock: number;
  stockBy: 1 | -1;
  warrantyMonths: number;
  shipsInDays: number;
  note: string | null;
  status: "active" | "paused";
}>;

export type BulkAction = "pause" | "resume" | "delete";

export type BulkResult = {
  changed: number;
  paused: number;
  /** What changed, for Undo; `pausedIds`: held ones paused, not deleted. */
  changedIds: string[];
  pausedIds: string[];
};

export type SubmissionStatus =
  "pending" | "approved" | "rejected" | "hidden" | "merged";

/** A row of My products → Submissions (`GET /seller/products`). */
export type Submission = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  category: string;
  status: SubmissionStatus;
  /** Set on `rejected`. */
  reason: string | null;
  /** The store's active offers on it. */
  offerCount: number;
  createdAt: string;
};

/** `GET /seller/products/:id`: a submission in the wizard's body shape. */
export type EditableSubmission = Omit<NewProduct, "brand" | "different"> & {
  id: string;
  status: SubmissionStatus;
  reason: string | null;
  brand: string | null;
};

export const SUGGESTION_FIELDS = [
  "title",
  "description",
  "images",
  "specs",
] as const;
export type SuggestionField = (typeof SUGGESTION_FIELDS)[number];

/** A row of My products → Edit suggestions (`GET /seller/suggestions`). */
export type SellerSuggestion = {
  id: string;
  product: { id: string; slug: string; title: string; image: string | null };
  field: SuggestionField;
  /** The new title or description, or a note on photos or specs. */
  text: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  createdAt: string;
};

export type ProductsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: { submissions: number; suggestions: number };
};

export const SHIPMENT_TABS = ["active", "delivered", "cancelled"] as const;
export type ShipmentTab = (typeof SHIPMENT_TABS)[number];

/** `GET /seller/shipments` (PRD §7.3). Money is cents. */
export type SellerShipmentRow = {
  id: string;
  orderNumber: string;
  paidAt: string;
  buyer: { name: string; city: string };
  status: SellerShipmentStatus;
  subtotal: number;
  sellerNet: number;
  /** The first 3. */
  items: { title: string; image: string; qty: number }[];
};

export type ShipmentsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<ShipmentTab, number>;
};

/** `GET /seller/shipments/:id`. */
export type SellerShipment = Omit<SellerShipmentRow, "items"> & {
  history: {
    status: SellerShipmentStatus;
    at: string;
    by: "auto" | "buyer" | "seller";
  }[];
  tracking: { number: string; carrier: string } | null;
  items: {
    title: string;
    image: string;
    variantLabel: string;
    qty: number;
    unitPrice: number;
  }[];
  sellerDiscount: number;
  code: string | null;
  /** What the buyer gets back if it is cancelled. */
  refund: number;
  /** 0.05 = 5%. */
  commissionRate: number;
  commission: number;
};

export const SELLER_CANCEL_REASONS = [
  "out_of_stock",
  "damaged",
  "buyer_asked",
] as const;
export type SellerCancelReason = (typeof SELLER_CANCEL_REASONS)[number];

/** `GET /seller/earnings` (PRD §7.3, 9G). Money is cents. */
export type SellerEarnings = {
  available: number;
  pending: number;
  lifetimeNet: number;
  commissionPaid: number;
  commissionRate: number;
  /** The last withdrawal's, to prefill the next. */
  bank: { holderName: string; iban: string } | null;
};

export const LEDGER_BUCKETS = ["all", "available", "pending"] as const;
export type LedgerBucket = (typeof LEDGER_BUCKETS)[number];

/** A row of `GET /seller/earnings/ledger`. */
export type SellerLedgerEntry = {
  id: string;
  kind:
    | "sale_pending"
    | "sale_released"
    | "sale_reversed"
    | "withdrawal"
    | "withdrawal_reversed"
    | "admin_adjustment"
    | (string & {});
  bucket: "available" | "pending";
  /** Signed. */
  amount: number;
  balanceAfter: number;
  at: string;
  order: { id: string; number: string } | null;
  ibanLast4: string | null;
};

export type LedgerMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  /** Nothing ever moved (else nothing in this tab). */
  empty: boolean;
};

/** A row of `GET /seller/withdrawals`. */
export type SellerWithdrawal = {
  id: string;
  amount: number;
  ibanLast4: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  createdAt: string;
};

export type PageMeta = Omit<LedgerMeta, "empty">;

export type CodeStatus =
  "active" | "paused" | "scheduled" | "expired" | "used_up";

/** A row of `GET /seller/discount-codes` (PRD §7.3). Money is cents. */
export type SellerCode = {
  id: string;
  code: string;
  type: "percent" | "fixed";
  /** Percent, or cents. */
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: string;
  /** `null`: it never ends. */
  endsAt: string | null;
  totalLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  /** Cents taken off so far. */
  given: number;
  isActive: boolean;
  status: CodeStatus;
  scope: { categories: ScopeItem[]; brands: ScopeItem[] };
  /** `count` is `null` until it goes out (a code that starts later). */
  announcement: { at: string; count: number | null } | null;
};

export type ScopeItem = { id: string; name: string };

/** The codes list's meta: uses in 30 days, cents given, codes active. */
export type CodesMeta = PageMeta & {
  stats: { redemptions: number; given: number; active: number };
};
export type ScopeOption = ScopeItem & { productCount: number };

/** `POST` / `PATCH /seller/discount-codes`. */
export type CodeInput = {
  code: string;
  type: SellerCode["type"];
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: string;
  /** `null`: it never ends. */
  endsAt: string | null;
  totalLimit: number | null;
  perUserLimit: number;
  scope: { categoryIds: string[]; brandIds: string[] };
  isActive?: boolean;
  announce?: true;
};

/** `GET /seller/reviews`: an approved review of one of the store's
 * products. */
export type SellerReview = Omit<ProductReview, "store"> & {
  product: PostProduct;
};

/** A published answer, or the store's own in any status. */
export type SellerAnswer = Answer & {
  status: PostStatus;
  reason: string | null;
  mine: boolean;
};

/** `GET /seller/questions`. */
export type SellerQuestion = {
  id: string;
  body: string;
  original: Original<{ body: string }>;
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

export type SellerPostsMeta = PageMeta & {
  counts: { unanswered: number; reviews: number };
  /** For the product dropdown. */
  products: { id: string; title: string }[];
  /** Reviews only. */
  summary?: { avg: number; count: number; stars: Record<string, number> };
};

export const QUESTION_FILTERS = ["unanswered", "answered", "all"] as const;
export const STAR_FILTERS = ["all", "5", "low"] as const;
export const REPORT_REASONS = ["rude", "spam", "offTopic", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** `GET|PATCH /seller/store` (PRD §7.3): the store page's editable fields. */
export type StoreSettings = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  description: L10nValue | null;
  businessType: "individual" | "company";
  returnDays: 0 | 7 | 14 | 30;
  contact: { email: string; phone: string };
  address: { country: string; city: string; line1: string };
};

/** `PATCH /seller/store`: only what changed. */
export type StorePatch = Partial<
  Omit<StoreSettings, "id" | "slug" | "description">
> & { description?: L10nValue };

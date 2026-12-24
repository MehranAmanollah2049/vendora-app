import type { AuditChange } from "./audit.model.js";
import type { L10n, Locale } from "../../lib/locale.js";
import type { ProductFields } from "../catalog/product.types.js";
import type { PublicSpec } from "../catalog/product-detail.types.js";
import type { OrderFields } from "../orders/order.model.js";
import type { OrderDetail } from "../orders/order.types.js";
import type { ShipmentFields } from "../orders/shipment.model.js";
import type { ProductHead } from "../seller/seller.types.js";
import type { LedgerEntryFields } from "../wallet/ledger-entry.model.js";
import type { PostProduct } from "../reviews/review.types.js";
import type {
  RequestFields,
  SellerPayload,
} from "../requests/request.model.js";

/** How many wait, since when the oldest waits, and when auto-process moves
 * the next one on (ISO; `null` while it is off). */
export type Queue = {
  count: number;
  oldest: string | null;
  next: string | null;
};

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
  subtotal: number; /** When auto-process moves it on (ISO), while it waits and auto-process is on. */
  autoAt: string | null;
};

/** `GET /admin/orders/:id`: the buyer's order and what Vendora earns. */
export type AdminOrder = Omit<OrderDetail, "paymentUrl" | "shipments"> & {
  buyer: { name: string; avatarUrl: string | null };
  commission: number;
  shipments: (OrderDetail["shipments"][number] & { commission: number })[];
};

/** The Products tabs (PRD §12.8): `pending` also holds live products with a
 * seller color in review (§4.2). */
export const ADMIN_PRODUCT_TABS = [
  "pending",
  "approved",
  "rejected",
  "hidden",
] as const;
export type AdminProductTab = (typeof ADMIN_PRODUCT_TABS)[number];

/** Who sent a product: its store, `null` for an admin's own. */
export type AdminProductBy = {
  name: string;
  logo: string | null;
  isPlatform: boolean;
} | null;

/** A row of `GET /admin/products`. */
export type AdminProductRow = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  category: string;
  status: "pending" | "approved" | "rejected" | "hidden";
  /** Why it was rejected. */
  reason: string | null;
  by: AdminProductBy;
  /** Seller colors waiting for an admin. */
  newColors: number;
  /** Active offers. */
  offerCount: number;
  createdAt: string;
  /** When auto-process moves it on (ISO), while it waits and auto-process is on. */
  autoAt: string | null;
};

/** `GET /admin/products/:id`: the review page. */
export type AdminProduct = Omit<
  AdminProductRow,
  "status" | "category" | "by" | "image"
> & {
  status: AdminProductRow["status"] | "merged";
  /** From the top down to the leaf. */
  category: string[];
  images: string[];
  by:
    | (NonNullable<AdminProductBy> & {
        owner: { name: string; avatarUrl: string | null } | null;
      })
    | null;
  /** Every spec of the leaf, in its order; `missing` when not filled. */
  specs: (PublicSpec | { key: string; name: string; type: "missing" })[];
  /** The colors its variants use; seller colors with their review status. */
  colors: {
    value: string;
    label: string;
    hex: string | null;
    status: "pending" | "approved";
    /** The store that named it; `null` for the category's own. */
    store: string | null;
    /** Its photo (PRD §4.1.1); `null` on an older product without one. */
    image: string | null;
  }[];
  description: string;
  /** The languages title and description are written in. */
  languages: Locale[];
  /** The offers waiting or live on it: variants, lowest price, units. */
  offers: { variants: number; price: number | null; stock: number };
  duplicates: (ProductHead & { match: number })[];
  /** Its variants, for the merge preview: equal `attrs` map to each other. */
  variants: {
    attrs: Record<string, string>;
    label: string;
    hex: string | null;
  }[];
  /** What the edit form starts from (`PATCH`), in full. */
  editable: {
    category: string;
    brand: string | null;
    title: L10n;
    description: L10n;
    images: string[];
    /** Each color's photo, by color value. */
    colorImages: Record<string, string>;
    specs: ProductFields["specs"];
  };
};

/** Edit suggestions' tabs (PRD §12.8). */
export const SUGGESTION_TABS = ["pending", "approved", "rejected"] as const;
export type SuggestionTab = (typeof SUGGESTION_TABS)[number];
export type SuggestionCounts = Record<SuggestionTab, number>;

/** One card of `GET /admin/suggestions`. `now`: the English text the page
 * has (before the approval, on approved ones); `null` on a photos or specs
 * note. */
export type AdminSuggestion = {
  id: string;
  product: { id: string; slug: string; title: string; image: string | null };
  store: { id: string; name: string; logo: string | null } | null;
  field: "title" | "description" | "images" | "specs";
  now: string | null;
  text: string;
  status: SuggestionTab;
  reason: string | null;
  createdAt: string;
  /** When auto-process moves it on (ISO), while it waits and auto-process is on. */
  autoAt: string | null;
};

/** Reviews & Q&A (PRD §4.15.1, §12.8): the kinds of post and their filter. */
export const MODERATION_TYPES = ["review", "question", "answer"] as const;
export type ModerationType = (typeof MODERATION_TYPES)[number];
export const MODERATION_TABS = [
  "pending",
  "approved",
  "rejected",
  "hidden",
] as const;
export type ModerationTab = (typeof MODERATION_TABS)[number];

/** One post in the queue; the text in the page's language with `original`
 * (PRD §4.15.3). A review has `rating`, `title`, `pros`, `cons`; an answer
 * its `question`; a question its approved `answerCount`. */
export type ModerationItem = {
  id: string;
  type: ModerationType;
  product: PostProduct;
  author: { name: string; avatarUrl: string | null };
  badge: "admin" | "seller" | "buyer" | null;
  rating: number | null;
  title: string | null;
  body: string;
  pros: string[];
  cons: string[];
  original: {
    lang: string;
    title?: string;
    body: string;
    pros?: string[];
    cons?: string[];
  } | null;
  question: {
    body: string;
    original: { lang: string; body: string } | null;
  } | null;
  answerCount: number | null;
  status: ModerationTab;
  reason: string | null;
  /** `by`: the admin's name, or `null` for auto-process. */
  decided: { by: string | null; at: string } | null;
  reports: {
    id: string;
    store: { name: string; logo: string | null };
    reason: string;
    note: string | null;
    createdAt: string;
  }[];
  createdAt: string;
  /** When auto-process moves it on (ISO), while it waits and auto-process is on. */
  autoAt: string | null;
};

/** A row of `GET /admin/brands` (10G): the L10n texts in full. */
export type AdminBrand = {
  id: string;
  slug: string;
  name: L10n;
  logo: string | null;
  description: L10n | null;
  /** The leaves its products sit in. */
  categories: { id: string; name: string }[];
  isActive: boolean;
  /** Its place on the home row, or `null`. */
  featuredOrder: number | null;
  /** Products of the brand, in any status. */
  productCount: number;
};

export type RequestType = RequestFields["type"];

/** A row of `GET /admin/requests` (10I). */
export type AdminRequest = {
  id: string;
  type: RequestType;
  status: RequestFields["status"];
  user: { id: string; name: string; email: string; avatarUrl: string | null };
  /** The seller form as sent. */
  store: SellerPayload | null;
  /** A close-store request's store; once closed, only its name. */
  closing: {
    name: string;
    slug: string | null;
    logo: string | null;
    openShipments: number;
  } | null;
  reason: string | null;
  /** `by`: the admin's name, `null` for auto-process. */
  decided: { by: string | null; at: string } | null;
  createdAt: string;
  /** When auto-process moves it on (ISO), while it waits and auto-process is on. */
  autoAt: string | null;
};

/** A row of `GET /admin/users` (10J). */
export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  /** `seller`: a user with a store; an admin with one is an admin. */
  role: "user" | "seller" | "admin";
  status: "active" | "deactivated";
  store: { id: string; name: string } | null;
  /** Orders they paid for (refunded ones too). */
  orders: number;
  /** Wallet balance, cents. */
  wallet: number;
  createdAt: string;
  /** The admin asking. */
  me: boolean;
};

/** `GET /admin/users/:id`. */
export type AdminUser = Omit<AdminUserRow, "store"> & {
  store: {
    id: string;
    name: string;
    slug: string;
    logo: string | null;
    city: string;
    salesCount: number;
    status: "active" | "suspended";
  } | null;
};

/** A row of `GET /admin/stores` (10K). */
export type AdminStoreRow = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  isPlatform: boolean;
  status: "active" | "suspended";
  /** Why it was suspended. */
  reason: string | null;
  /** `null` for Vendora. */
  owner: { id: string; name: string; avatarUrl: string | null } | null;
  city: string;
  rating: { avg: number; count: number };
  salesCount: number;
  /** Cents; `null` for Vendora, whose sales go to the platform. */
  balance: { available: number; pending: number } | null;
  createdAt: string;
};

export type StoreCounts = { all: number; active: number; suspended: number };

/** `GET /admin/stores/:id`. */
export type AdminStore = AdminStoreRow & {
  contact: { email: string; phone: string };
  productCount: number;
  /** Live offers, and those its suspension holds. */
  offerCount: number;
};

/** `GET /admin/finance/summary` (10M, PRD §4.25), cents. */
export type FinanceSummary = Pick<
  AdminDashboard,
  "days" | "commissionRate" | "chart" | "topStores"
> & {
  kpis: Pick<
    AdminDashboard["kpis"],
    "gmv" | "orders" | "revenue" | "commissions"
  > & {
    /** What every seller store holds now. */
    sellerBalances: { available: number; pending: number };
    /** Wallet top-ups over the days. */
    deposits: number;
  };
};

type StoreRef = {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  isPlatform: boolean;
};

/** A row of `GET /admin/finance/ledger`. */
export type AdminLedgerEntry = {
  id: string;
  at: string;
  account:
    | { type: "platform"; id: null; name: "" }
    | { type: "wallet"; id: string; name: string; avatarUrl: string | null }
    | ({ type: "store" } & StoreRef);
  kind: LedgerEntryFields["kind"];
  bucket: LedgerEntryFields["bucket"];
  /** Cents, signed. */
  amount: number;
  order: { id: string; number: string } | null;
  /** An adjustment's note. */
  note: string | null;
};

/** A row of `GET /admin/withdrawals`. */
export type AdminWithdrawal = {
  id: string;
  store: StoreRef;
  /** The store owner's name. */
  owner: string | null;
  amount: number;
  holderName: string;
  ibanLast4: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** When auto-process moves it on (ISO), while it waits and auto-process is on. */
  autoAt: string | null;
};

/** `GET /admin/finance/accounts`: where an adjustment can go. */
export type AdminAccount = {
  owner: `user:${string}` | `store:${string}`;
  type: "wallet" | "store";
  name: string;
  /** A person's email. */
  sub: string | null;
  /** Their photo or the store's logo. */
  image: string | null;
  available: number;
};

/** A row of `GET /admin/banners` (10N). */
export type AdminBanner = {
  id: string;
  placement: "home" | "search";
  image: L10n;
  link: string;
  title: L10n | null;
  order: number;
  isActive: boolean;
};

/** A row of `GET /admin/audit-log` (10P). */
export type AdminAuditEntry = {
  id: string;
  at: string;
  actor: "auto" | { id: string; name: string; avatarUrl: string | null };
  action: string;
  entity: string;
  entityId: string | null;
  /** The changed record's name: plain or localized text. */
  target: string | Partial<Record<"en" | "fa" | "ar" | "ckb", string>> | null;
  /** Changed fields, `from` → `to`; a value too big to show is absent. */
  changes: AuditChange[];
};

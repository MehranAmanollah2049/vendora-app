// Written from PRD §7.3 (Admin). Money is integer cents.
import type { OrderDetail, PaymentMethod } from "~/modules/orders/types";
import type { L10nValue } from "~/components/l10n-field";
import type { Locale } from "~/i18n/routing";
import type { RequestStatus, SellerStore } from "~/modules/requests/types";
import type { ProductSpec } from "~/modules/products/types";
import type {
  DashboardDays,
  NewProduct,
  ProductHead,
} from "~/modules/seller/types";

/** How many wait, since when the oldest waits, and when auto-process moves
 * the next one on (ISO; `null` while it is off). */
export type Queue = {
  count: number;
  oldest: string | null;
  next: string | null;
};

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
  /** When auto-process moves it on (ISO); `null` unless it waits with auto-process on. */
  autoAt: string | null;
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

/** The Products tabs: In review first (PRD §12.8). */
export const PRODUCT_TABS = [
  "pending",
  "approved",
  "rejected",
  "hidden",
] as const;
export type ProductTab = (typeof PRODUCT_TABS)[number];

/** `GET /admin/products?status&page`. */
export type AdminProductRow = {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  brand: string | null;
  category: string;
  status: ProductTab;
  reason: string | null;
  /** The store that sent it; `null` for an admin's own. */
  by: { name: string; logo: string | null; isPlatform: boolean } | null;
  /** Seller colors in review. */
  newColors: number;
  offerCount: number;
  createdAt: string;
  /** When auto-process moves it on (ISO); `null` unless it waits with auto-process on. */
  autoAt: string | null;
};

export type AdminProductsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<ProductTab, number>;
  /** The stores that sent products, for the filter. */
  stores: { id: string; name: string }[];
};

/** `GET /admin/products/:id`: the review page. */
export type AdminProduct = Omit<
  AdminProductRow,
  "status" | "category" | "by" | "image"
> & {
  status: ProductTab | "merged";
  /** From the top down to the leaf. */
  category: string[];
  images: string[];
  by:
    | (NonNullable<AdminProductRow["by"]> & {
        owner: { name: string; avatarUrl: string | null } | null;
      })
    | null;
  specs: (ProductSpec | { key: string; name: string; type: "missing" })[];
  colors: {
    value: string;
    label: string;
    hex: string | null;
    status: "pending" | "approved";
    store: string | null;
    /** Its photo (PRD §4.1.1); `null` on an older product without one. */
    image: string | null;
  }[];
  description: string;
  languages: Locale[];
  offers: { variants: number; price: number | null; stock: number };
  duplicates: (ProductHead & { match: number })[];
  variants: {
    attrs: Record<string, string>;
    label: string;
    hex: string | null;
  }[];
  editable: {
    category: string;
    brand: string | null;
    title: L10nValue;
    description: L10nValue;
    images: string[];
    /** Each color's photo, by color value. */
    colorImages: Record<string, string>;
    specs: Record<string, string | number | boolean | string[]>;
  };
};

/** `PATCH /admin/products/:id`. */
export type ProductEdit = Pick<
  NewProduct,
  "brand" | "title" | "description" | "images" | "specs"
> & {
  /** Only the colors whose photo changes. */
  colorImages?: Record<string, string>;
};

/** Edit suggestions' tabs: In review first (PRD §12.8). */
export const SUGGESTION_TABS = ["pending", "approved", "rejected"] as const;
export type SuggestionTab = (typeof SUGGESTION_TABS)[number];

/** `GET /admin/suggestions?status&page`. `now`: the page's English text
 * (before the approval, on approved ones); `null` on a photos or specs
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
  /** When auto-process moves it on (ISO); `null` unless it waits with auto-process on. */
  autoAt: string | null;
};

export type AdminSuggestionsMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<SuggestionTab, number>;
};

/** Reviews & Q&A (PRD §12.8): the kinds of post, and the status filter. */
export const MODERATION_TYPES = ["review", "question", "answer"] as const;
export type ModerationType = (typeof MODERATION_TYPES)[number];
export const MODERATION_TABS = [
  "pending",
  "approved",
  "rejected",
  "hidden",
] as const;
export type ModerationTab = (typeof MODERATION_TABS)[number];

/** `GET /admin/moderation/:type`. */
export type ModerationItem = {
  id: string;
  type: ModerationType;
  product: { id: string; slug: string; title: string; image: string | null };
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
  /** `by` is `null` for auto-process. */
  decided: { by: string | null; at: string } | null;
  reports: {
    id: string;
    store: { name: string; logo: string | null };
    reason: "rude" | "spam" | "offTopic" | "other";
    note: string | null;
    createdAt: string;
  }[];
  createdAt: string;
  /** When auto-process moves it on (ISO); `null` unless it waits with auto-process on. */
  autoAt: string | null;
};

export type ModerationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts: Record<ModerationType, number>;
};

export const ATTRIBUTE_TYPES = [
  "text",
  "number",
  "select",
  "multiselect",
  "boolean",
  "color",
] as const;
export type AttributeType = (typeof ATTRIBUTE_TYPES)[number];

/** PRD §3.3 AttributeDef, as the builder edits it. */
export type AttributeDef = {
  key: string;
  name: L10nValue;
  group: L10nValue;
  type: AttributeType;
  unit?: string;
  min?: number;
  max?: number;
  options?: { value: string; label: L10nValue; hex?: string }[];
  isRequired: boolean;
  isFilterable: boolean;
  isVariant: boolean;
  isIdentity: boolean;
  better: "higher" | "lower" | null;
};

/** `GET /admin/categories`: `productCount` counts products in it and below. */
export type AdminCategory = {
  id: string;
  slug: string;
  name: L10nValue;
  shortName?: L10nValue;
  parentId: string | null;
  icon?: string;
  image?: string;
  attributes: AttributeDef[];
  order: number;
  isActive: boolean;
  productCount: number;
};

/** `POST /admin/categories`, and `PATCH` (no `parentId`, plus `attributes`). */
export type CategoryInput = {
  name?: L10nValue;
  shortName?: L10nValue | null;
  parentId?: string | null;
  isActive?: boolean;
  attributes?: AttributeDef[];
};

/** Catalog → Brands (10G): a row, the texts in full. */
export type AdminBrand = {
  id: string;
  slug: string;
  name: L10nValue;
  logo: string | null;
  description: L10nValue | null;
  /** The leaves its products sit in. */
  categories: { id: string; name: string }[];
  isActive: boolean;
  /** Its place on the home row, or `null`. */
  featuredOrder: number | null;
  productCount: number;
};

export type BrandInput = {
  name?: L10nValue;
  logo?: string | null;
  description?: L10nValue | null;
  isActive?: boolean;
  featuredOrder?: number | null;
};

export type PageMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

/** Requests (10I): the queue's types and its two lists. */
export const REQUEST_TYPES = ["seller", "admin", "close_store"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export type AdminRequest = {
  id: string;
  type: RequestType;
  status: RequestStatus;
  user: { id: string; name: string; email: string; avatarUrl: string | null };
  store: SellerStore | null;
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
  /** When auto-process moves it on (ISO); `null` unless it waits with auto-process on. */
  autoAt: string | null;
};

export type AdminRequestsMeta = PageMeta & {
  counts: Record<RequestType, number>;
};

/** A row of `GET /admin/users` (10J). */
export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  /** `seller`: a user with a store; an admin with one is an admin. */
  role: UserRole;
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

export const USER_ROLES = ["user", "seller", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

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

export const STORE_TABS = ["all", "active", "suspended"] as const;
export type StoreTab = (typeof STORE_TABS)[number];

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
  owner: { id: string; name: string; avatarUrl: string | null } | null;
  city: string;
  rating: { avg: number; count: number };
  salesCount: number;
  /** Cents; `null` for Vendora. */
  balance: { available: number; pending: number } | null;
  createdAt: string;
};

export type AdminStoresMeta = PageMeta & { counts: Record<StoreTab, number> };

/** `GET /admin/stores/:id`. */
export type AdminStore = AdminStoreRow & {
  contact: { email: string; phone: string };
  productCount: number;
  offerCount: number;
};

/** `GET /admin/finance/summary` (10M, PRD §7.3), cents. */
export type FinanceSummary = Pick<
  AdminDashboard,
  "days" | "commissionRate" | "chart" | "topStores"
> & {
  kpis: Pick<
    AdminDashboard["kpis"],
    "gmv" | "orders" | "revenue" | "commissions"
  > & {
    sellerBalances: { available: number; pending: number };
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

export const LEDGER_ACCOUNTS = ["all", "wallet", "store", "platform"] as const;
export type LedgerAccount = (typeof LEDGER_ACCOUNTS)[number];

/** A row of `GET /admin/finance/ledger`. */
export type AdminLedgerEntry = {
  id: string;
  at: string;
  account:
    | { type: "platform"; id: null; name: "" }
    | { type: "wallet"; id: string; name: string; avatarUrl: string | null }
    | ({ type: "store" } & StoreRef);
  kind: string;
  bucket: "available" | "pending";
  amount: number;
  order: { id: string; number: string } | null;
  note: string | null;
};
export type EmptyMeta = PageMeta & { empty: boolean };

/** A row of `GET /admin/withdrawals`. */
export type AdminWithdrawal = {
  id: string;
  store: StoreRef;
  owner: string | null;
  amount: number;
  holderName: string;
  ibanLast4: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** When auto-process moves it on (ISO); `null` unless it waits with auto-process on. */
  autoAt: string | null;
};

/** `GET /admin/finance/accounts`. */
export type AdminAccount = {
  owner: string;
  type: "wallet" | "store";
  name: string;
  sub: string | null;
  image: string | null;
  available: number;
};

/** A row of `GET /admin/banners` (10N). */
export type AdminBanner = {
  id: string;
  placement: BannerPlacement;
  image: L10nValue;
  link: string;
  title: L10nValue | null;
  order: number;
  isActive: boolean;
};
export const BANNER_PLACEMENTS = ["home", "search"] as const;
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];
export type BannerInput = Partial<Omit<AdminBanner, "id" | "order">>;

/** `GET /admin/settings` (10O, PRD §3.22). */
/** `GET /admin/stories/generator`: the last batch, its live stories, and the
 * tick that writes the next one. */
export type StoryGenerator = {
  lastAt: string | null;
  nextAt: string;
  live: number;
  /** The saved gap between batches. */
  everyHours: number;
};

export type AdminSettings = {
  autoProcess: { enabled: boolean; intervalSec: number };
  commissionRate: number;
  shippingFee: number;
  freeShippingOver: number | null;
  paymentTimeoutMin: number;
  /** Hours between the story generator's batches, 12-hour steps. */
  storyEveryHours: number;
};

export const AUDIT_ACTORS = ["all", "people", "auto"] as const;
export type AuditActor = (typeof AUDIT_ACTORS)[number];

/** A row of `GET /admin/audit-log` (10P). */
export type AdminAuditEntry = {
  id: string;
  at: string;
  actor: "auto" | { id: string; name: string; avatarUrl: string | null };
  action: string;
  entity: string;
  entityId: string | null;
  /** The changed record's name: plain or localized text. */
  target: string | Partial<Record<Locale, string>> | null;
  /** Changed fields; `from`/`to` are absent when too big to show. */
  changes: { field: string; from?: unknown; to?: unknown }[];
};

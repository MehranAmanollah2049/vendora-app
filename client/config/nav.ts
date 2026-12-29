import {
  AddSquareIcon,
  Audit01Icon,
  Award01Icon,
  Flag02Icon,
  HierarchyIcon,
  Image01Icon,
  Invoice01Icon,
  PencilEdit02Icon,
  UserCheck01Icon,
  UserMultipleIcon,
  BubbleChatIcon,
  CheckmarkBadge01Icon,
  Clock01Icon,
  Coins01Icon,
  DashboardSquare01Icon,
  DeliveryTruck01Icon,
  DiscountTag01Icon,
  FireIcon,
  Location01Icon,
  Notification01Icon,
  PackageIcon,
  ReturnRequestIcon,
  SecurityCheckIcon,
  Settings02Icon,
  ShoppingBag02Icon,
  Store01Icon,
  Tag01Icon,
  UserCircleIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { HeartIcon } from "~/ui/heart";

// Storefront links (PRD §12.1). `key` is the label in the `shell` messages.

const BEST_SELLERS = "/products?sort=best-selling";

/** Header, row 2. */
export const QUICK_LINKS = [
  { key: "deals", href: "/deals", icon: DiscountTag01Icon },
  { key: "bestSellers", href: BEST_SELLERS, icon: FireIcon },
  { key: "products", href: "/products", icon: ShoppingBag02Icon },
  { key: "brands", href: "/brands", icon: Tag01Icon },
  { key: "stores", href: "/stores", icon: Store01Icon },
] as const;

export const FOOTER_COLUMNS = [
  {
    key: "shop",
    links: [
      { key: "deals", href: "/deals" },
      { key: "allProducts", href: "/products" },
      { key: "bestSellers", href: BEST_SELLERS },
      { key: "newArrivals", href: "/products?sort=newest" },
      { key: "compare", href: "/compare" },
    ],
  },
  {
    key: "yourAccount",
    links: [
      { key: "orders", href: "/account/orders" },
      { key: "wallet", href: "/account/wallet" },
      { key: "lists", href: "/account/lists" },
      { key: "addresses", href: "/account/addresses" },
      { key: "visits", href: "/account/visits" },
    ],
  },
  {
    key: "sellOnVendora",
    links: [
      { key: "becomeSeller", href: "/account/partner" },
      { key: "sellerPanel", href: "/seller" },
    ],
  },
] as const;

/** Labels are `trust.<key>.title` and `trust.<key>.text`. */
export const TRUST_ITEMS = [
  { key: "tracking", icon: DeliveryTruck01Icon },
  { key: "refunds", icon: ReturnRequestIcon },
  { key: "reviewed", icon: CheckmarkBadge01Icon },
  { key: "payment", icon: SecurityCheckIcon },
] as const;

/** The user panel (PRD §12.6): the desktop sidebar in this order; the phone
 * account home groups them. Labels are `account.nav.<key>`. */
export const ACCOUNT_NAV = {
  overview: { href: "/account", icon: DashboardSquare01Icon },
  dashboard: { href: "/account/dashboard", icon: DashboardSquare01Icon },
  orders: { href: "/account/orders", icon: PackageIcon },
  wallet: { href: "/account/wallet", icon: Wallet01Icon },
  lists: { href: "/account/lists", icon: HeartIcon },
  visits: { href: "/account/visits", icon: Clock01Icon },
  addresses: { href: "/account/addresses", icon: Location01Icon },
  reviews: { href: "/account/reviews", icon: BubbleChatIcon },
  notifications: { href: "/account/notifications", icon: Notification01Icon },
  partner: { href: "/account/partner", icon: Store01Icon },
  profile: { href: "/account/profile", icon: UserCircleIcon },
} as const;
export type AccountPage = keyof typeof ACCOUNT_NAV;

export const ACCOUNT_SIDEBAR = [
  "overview",
  "orders",
  "wallet",
  "lists",
  "visits",
  "addresses",
  "reviews",
  "notifications",
  "partner",
  "profile",
] as const satisfies readonly AccountPage[];

export const ACCOUNT_GROUPS = {
  shopping: ["dashboard", "orders", "lists", "visits", "addresses", "reviews"],
  account: ["notifications", "partner", "profile"],
} as const satisfies Record<string, readonly AccountPage[]>;

/** The page a path belongs to: an order is under Orders, a list under Lists. */
export function pageOf(pathname: string): AccountPage | undefined {
  if (pathname === "/account" || pathname === "/account/dashboard") {
    return "overview";
  }
  return ACCOUNT_SIDEBAR.find(
    (key) => key !== "overview" && pathname.startsWith(ACCOUNT_NAV[key].href),
  );
}

/** The seller panel (PRD §12.7): the desktop sidebar in this order; the phone
 * menu groups them. `/seller` is the dashboard on desktop and the menu on
 * phones. Labels are `seller.nav.<key>`. */
export const SELLER_NAV = {
  dashboard: { href: "/seller/dashboard", icon: DashboardSquare01Icon },
  sell: { href: "/seller/sell", icon: AddSquareIcon },
  offers: { href: "/seller/offers", icon: Tag01Icon },
  products: { href: "/seller/products", icon: PackageIcon },
  shipments: { href: "/seller/shipments", icon: DeliveryTruck01Icon },
  earnings: { href: "/seller/earnings", icon: Coins01Icon },
  reviews: { href: "/seller/reviews", icon: BubbleChatIcon },
  codes: { href: "/seller/codes", icon: DiscountTag01Icon },
  store: { href: "/seller/store", icon: Settings02Icon },
} as const;
export type SellerPage = keyof typeof SELLER_NAV;

export const SELLER_SIDEBAR = Object.keys(SELLER_NAV) as SellerPage[];

export const SELLER_GROUPS = {
  selling: ["dashboard", "sell", "offers", "products", "reviews"],
  money: ["shipments", "earnings", "codes"],
  store: ["store"],
} as const satisfies Record<string, readonly SellerPage[]>;

/** The seller page a path belongs to: a shipment is under Shipments. */
export function sellerPageOf(pathname: string): SellerPage | undefined {
  if (pathname === "/seller") return "dashboard";
  return SELLER_SIDEBAR.find((key) =>
    pathname.startsWith(SELLER_NAV[key].href),
  );
}

/** The admin panel (PRD §12.8, board `Admin`): the desktop sidebar and the
 * phone menu in these groups. `/admin` is the dashboard on desktop and the
 * menu on phones. Labels are `admin.nav.<key>` and `admin.groups.<group>`. */
export const ADMIN_NAV = {
  dashboard: { href: "/admin/dashboard", icon: DashboardSquare01Icon },
  orders: { href: "/admin/orders", icon: Invoice01Icon },
  products: { href: "/admin/products", icon: PackageIcon },
  suggestions: { href: "/admin/suggestions", icon: PencilEdit02Icon },
  moderation: { href: "/admin/moderation", icon: Flag02Icon },
  categories: { href: "/admin/categories", icon: HierarchyIcon },
  brands: { href: "/admin/brands", icon: Award01Icon },
  offers: { href: "/admin/offers", icon: Tag01Icon },
  requests: { href: "/admin/requests", icon: UserCheck01Icon },
  users: { href: "/admin/users", icon: UserMultipleIcon },
  stores: { href: "/admin/stores", icon: Store01Icon },
  codes: { href: "/admin/discount-codes", icon: DiscountTag01Icon },
  home: { href: "/admin/home-content", icon: Image01Icon },
  finance: { href: "/admin/finance", icon: Coins01Icon },
  settings: { href: "/admin/settings", icon: Settings02Icon },
  audit: { href: "/admin/audit-log", icon: Audit01Icon },
} as const;
export type AdminPage = keyof typeof ADMIN_NAV;

/** Where Sell and My offers live: the seller panel, or Vendora's in the
 * admin panel (10H), keyed by `SellerScope`. */
export const SELL_PAGES = {
  seller: {
    home: "/seller",
    offers: SELLER_NAV.offers.href,
    sell: SELLER_NAV.sell.href,
    newProduct: `${SELLER_NAV.sell.href}/new`,
  },
  vendora: {
    home: "/admin",
    offers: ADMIN_NAV.offers.href,
    sell: `${ADMIN_NAV.offers.href}/sell`,
    newProduct: `${ADMIN_NAV.products.href}/new`,
  },
} as const;

export const ADMIN_GROUPS = {
  overview: ["dashboard", "orders"],
  catalog: [
    "products",
    "suggestions",
    "moderation",
    "categories",
    "brands",
    "offers",
  ],
  people: ["requests", "users", "stores"],
  marketing: ["codes", "home"],
  system: ["finance", "settings", "audit"],
} as const satisfies Record<string, readonly AdminPage[]>;

const ADMIN_PAGES = Object.keys(ADMIN_NAV) as AdminPage[];

/** The admin page a path belongs to: an order is under Orders. */
export function adminPageOf(pathname: string): AdminPage | undefined {
  if (pathname === "/admin") return "dashboard";
  return ADMIN_PAGES.find((key) => pathname.startsWith(ADMIN_NAV[key].href));
}

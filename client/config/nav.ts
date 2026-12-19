import {
  CheckmarkBadge01Icon,
  DeliveryTruck01Icon,
  DiscountTag01Icon,
  FireIcon,
  ReturnRequestIcon,
  SecurityCheckIcon,
  ShoppingBag02Icon,
  Store01Icon,
  Tag01Icon,
} from "@hugeicons/core-free-icons";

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

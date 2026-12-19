// Cached stats (PRD §4.5, §3.5), computed from the seeded offers and
// reviews the way the services will keep them.
import type { SeedContext } from "../context.js";
import type { ReviewDoc } from "./community.js";
import { effectivePrice, isOnSale, type OfferDoc } from "./offers.js";
import type { ProductDoc } from "./products.js";
import type { StoreDoc } from "./stores.js";

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)]! : 0;
};

const averageRating = (rated: ReviewDoc[]) =>
  rated.length
    ? Math.round(
        (rated.reduce((n, r) => n + r.rating, 0) / rated.length) * 100,
      ) / 100
    : 0;

export function fillStats(
  ctx: SeedContext,
  products: ProductDoc[],
  offers: OfferDoc[],
  reviews: ReviewDoc[],
  stores: StoreDoc[],
) {
  for (const p of products) {
    const live = offers.filter(
      (o) => o.productId.equals(p._id) && o.status === "active" && o.stock > 0,
    );
    const rated = reviews.filter((r) => r.productId.equals(p._id));
    Object.assign(p.stats, {
      minPrice: live.length
        ? Math.min(...live.map((o) => effectivePrice(o, ctx.now)))
        : null,
      maxDiscountPct: Math.max(
        0,
        ...live
          .filter((o) => isOnSale(o, ctx.now))
          .map((o) => Math.round(((o.price - o.salePrice!) / o.price) * 100)),
      ),
      inStock: live.length > 0,
      sellerCount: new Set(live.map((o) => o.storeId.toHexString())).size,
      ratingCount: rated.length,
      ratingAvg: averageRating(rated),
    });
  }
  for (const s of stores) {
    const active = offers.filter(
      (o) => o.storeId.equals(s._id) && o.status === "active",
    );
    const productIds = new Set(active.map((o) => o.productId.toHexString()));
    // shortcut: every review of what the store sells, until reviewers are
    // buyers of a store (12A).
    const rated = reviews.filter((r) =>
      productIds.has(r.productId.toHexString()),
    );
    s.rating = {
      avg: averageRating(rated),
      count: rated.length,
    };
    s.stats = {
      // shortcut: a share of the made-up product sales until orders exist (12A).
      salesCount: products
        .filter((p) => productIds.has(p._id.toHexString()))
        .reduce(
          (n, p) =>
            n +
            Math.round(p.stats.salesCount / Math.max(1, p.stats.sellerCount)),
          0,
        ),
      productCount: productIds.size,
      shipsInDays: median(active.map((o) => o.shipsInDays)),
      hasDeals: active.some((o) => isOnSale(o, ctx.now)),
    };
  }
}

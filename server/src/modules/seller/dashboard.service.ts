import { trusted, type Types } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Suggestion } from "../catalog/suggestion.model.js";
import { describeVariants } from "../catalog/variant-label.service.js";
import { DiscountCode } from "../discounts/discount-code.model.js";
import { Order } from "../orders/order.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { Store } from "../stores/store.model.js";
import { Account } from "../wallet/account.model.js";
import type { SellerDashboard, SellerSummary } from "./seller.types.js";

/** "Only N left" and below (PRD §14.5). */
export const LOW_STOCK = 3;
const LISTED = 5;
export const DAY = 86_400_000;

/** Paid for and not cancelled: what counts as sold. */
export const SOLD = ["paid", "checking", "sending", "delivered"] as const;
const ACTIVE = ["paid", "checking", "sending"] as const;

/** Active offers with `LOW_STOCK` or fewer units nobody holds. */
const lowStockOf = (storeId: Types.ObjectId) => ({
  storeId,
  status: "active" as const,
  $expr: trusted({
    $lte: [{ $subtract: ["$stock", "$reserved"] }, LOW_STOCK],
  }),
});

async function storeById(storeId: Types.ObjectId) {
  const store = await Store.findById(storeId).lean();
  // Closed since the request started: nothing of it is left to show.
  if (!store) throw new NotFoundError("Store not found");
  return store;
}

/** The seller panel frame (PRD §12.7): the store, the balance, the badges. */
export async function sellerSummary(
  storeId: Types.ObjectId,
): Promise<SellerSummary> {
  const [store, account, shipments, offers, inReview, suggestions] =
    await Promise.all([
      storeById(storeId),
      Account.findOne({ owner: `store:${storeId.toHexString()}` }).lean(),
      Shipment.countDocuments({
        storeId,
        status: trusted({ $in: [...ACTIVE] }),
      }),
      Offer.countDocuments(lowStockOf(storeId)),
      Product.countDocuments({
        "createdBy.storeId": storeId,
        status: "pending",
      }),
      Suggestion.countDocuments({ storeId, status: "pending" }),
    ]);
  return {
    store: {
      id: store._id.toHexString(),
      name: store.name,
      slug: store.slug,
      logo: store.logo ?? null,
      status: store.status,
      rating: store.rating,
      createdAt: store.createdAt.toISOString(),
    },
    balance: {
      available: account?.available ?? 0,
      pending: account?.pending ?? 0,
    },
    badges: { shipments, offers, products: inReview + suggestions },
  };
}

export const dayOf = (at: Date) => at.toISOString().slice(0, 10);

/**
 * The dashboard (PRD §12.7): sales of the last `days` against the `days`
 * before, the daily chart, low stock and the latest shipments.
 * shortcut: days are UTC days, so a sale late at night in Tehran can land on
 * the next bar; pass the browser's time zone if sellers notice.
 */
export async function sellerDashboard(
  storeId: Types.ObjectId,
  days: 7 | 30,
  locale: Locale,
  now = new Date(),
): Promise<SellerDashboard> {
  const today = Date.parse(dayOf(now));
  const start = new Date(today - (days - 1) * DAY);
  const before = new Date(start.getTime() - days * DAY);

  const [store, account, byDay, activeShipments, low, latest, offers, code] =
    await Promise.all([
      storeById(storeId),
      Account.findOne({ owner: `store:${storeId.toHexString()}` }).lean(),
      // A shipment is made when its order is paid for, minutes at most.
      Shipment.aggregate<{
        _id: string;
        sales: number;
        net: number;
        orders: number;
      }>([
        {
          $match: {
            storeId,
            status: trusted({ $in: [...SOLD] }),
            createdAt: trusted({ $gte: before }),
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
            },
            sales: { $sum: { $subtract: ["$subtotal", "$sellerDiscount"] } },
            net: { $sum: "$sellerNet" },
            orders: { $sum: 1 },
          },
        },
      ]),
      Shipment.countDocuments({
        storeId,
        status: trusted({ $in: [...ACTIVE] }),
      }),
      Offer.aggregate<{
        _id: Types.ObjectId;
        productId: Types.ObjectId;
        variantId: Types.ObjectId;
        left: number;
      }>([
        { $match: lowStockOf(storeId) },
        {
          $project: {
            productId: 1,
            variantId: 1,
            left: { $max: [0, { $subtract: ["$stock", "$reserved"] }] },
          },
        },
        { $sort: { left: 1, _id: 1 } },
        { $limit: LISTED },
      ]),
      Shipment.find({ storeId, status: trusted({ $ne: "awaiting_payment" }) })
        .sort({ createdAt: -1, _id: -1 })
        .limit(LISTED)
        .lean(),
      Offer.exists({ storeId }),
      DiscountCode.exists({ storeId }),
    ]);

  const sums = new Map(byDay.map((d) => [d._id, d]));
  const chart = Array.from({ length: days }, (_, i) => {
    const date = dayOf(new Date(start.getTime() + i * DAY));
    const d = sums.get(date);
    return { date, sales: d?.sales ?? 0, orders: d?.orders ?? 0 };
  });
  const firstDay = dayOf(start);
  const previous = byDay.filter((d) => d._id < firstDay);
  const current = byDay.filter((d) => d._id >= firstDay);
  const total = (of: typeof byDay, key: "sales" | "net" | "orders") =>
    of.reduce((sum, d) => sum + d[key], 0);

  const [products, orders] = await Promise.all([
    Product.find({ _id: trusted({ $in: low.map((o) => o.productId) }) })
      .select("title images categoryId variantAxes colors")
      .lean(),
    Order.find({ _id: trusted({ $in: latest.map((s) => s.orderId) }) })
      .select("number")
      .lean(),
  ]);
  const lowRows = low.flatMap((offer) => {
    const product = products.find((p) => p._id.equals(offer.productId));
    return product ? [{ offer, product }] : [];
  });
  const describe = await describeVariants(lowRows, locale);

  return {
    days,
    kpis: {
      sales: total(current, "sales"),
      previousSales: total(previous, "sales"),
      net: total(current, "net"),
      pending: account?.pending ?? 0,
      activeShipments,
      orders: total(current, "orders"),
      rating: store.rating,
    },
    chart,
    lowStock: lowRows.map(({ offer, product }) => {
      const { label, hex, image } = describe(offer, product);
      return {
        offerId: offer._id.toHexString(),
        title: localize(product.title, locale),
        image,
        variant: { label, hex },
        stock: offer.left,
      };
    }),
    latest: latest.map((s) => ({
      id: s._id.toHexString(),
      orderNumber: orders.find((o) => o._id.equals(s.orderId))?.number ?? "",
      title: localize(s.items[0]!.title, locale),
      image: s.items[0]!.image,
      itemCount: s.items.length,
      status: s.status,
      sellerNet: s.sellerNet,
      createdAt: s.createdAt.toISOString(),
    })),
    checklist:
      offers || latest.length > 0
        ? null
        : {
            storePage: Boolean(store.logo && store.description?.en),
            code: Boolean(code),
          },
  };
}

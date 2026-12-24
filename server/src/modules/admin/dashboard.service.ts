import { trusted, type Model, type Types } from "mongoose";

import { Product } from "../catalog/product.model.js";
import { Suggestion } from "../catalog/suggestion.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { Answer } from "../questions/answer.model.js";
import { Question } from "../questions/question.model.js";
import { Request } from "../requests/request.model.js";
import { Review } from "../reviews/review.model.js";
import { DAY, dayOf, SOLD } from "../seller/dashboard.service.js";
import { readSettings } from "../settings/settings.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Withdrawal } from "../wallet/withdrawal.model.js";
import { IN_REVIEW } from "./products.service.js";
import type { AdminDashboard, AdminSummary, Queue } from "./admin.types.js";

const TOP_STORES = 5;

/** The waiting items of some collections, as one queue. */
async function queue(
  models: Model<{ createdAt: Date; autoAt?: Date }>[],
  waiting: Record<string, unknown> = { status: "pending" },
): Promise<Queue> {
  const parts = await Promise.all(
    models.map(async (m) => {
      const [count, oldest, next] = await Promise.all([
        m.countDocuments(waiting),
        m.findOne(waiting).sort({ createdAt: 1 }).select("createdAt").lean(),
        m
          .findOne({ ...waiting, autoAt: trusted({ $exists: true }) })
          .sort({ autoAt: 1 })
          .select("autoAt")
          .lean(),
      ]);
      return { count, oldest: oldest?.createdAt, next: next?.autoAt };
    }),
  );
  const first = (dates: (Date | undefined)[]) => {
    const times = dates.flatMap((d) => (d ? [d.getTime()] : []));
    return times.length ? new Date(Math.min(...times)).toISOString() : null;
  };
  return {
    count: parts.reduce((sum, p) => sum + p.count, 0),
    oldest: first(parts.map((p) => p.oldest)),
    next: first(parts.map((p) => p.next)),
  };
}

const as = (m: unknown) => m as Model<{ createdAt: Date; autoAt?: Date }>;

/** The admin panel frame (PRD §12.8): the Auto-process strip and the counts
 * of the queues in the nav and in "Waiting for you". */
export async function adminSummary(): Promise<AdminSummary> {
  const [settings, requests, products, suggestions, moderation, withdrawals] =
    await Promise.all([
      readSettings(),
      queue([as(Request)]),
      queue([as(Product)], IN_REVIEW),
      queue([as(Suggestion)]),
      queue([as(Review), as(Question), as(Answer)]),
      queue([as(Withdrawal)]),
    ]);
  return {
    autoProcess: settings.autoProcess,
    waiting: { requests, products, suggestions, moderation, withdrawals },
  };
}

type Day = {
  _id: string;
  sales: number;
  orders: Types.ObjectId[];
  commissions: number;
  vendoraSales: number;
  shipping: number;
  platformDiscounts: number;
};

/**
 * The admin dashboard (PRD §12.8, §4.25): GMV of every store over the last
 * `days` against the `days` before, the daily chart, platform revenue
 * (commissions + Vendora's own sales + shipping − platform codes), sign-ups
 * and the top stores. Sales are as the seller dashboard counts them.
 * shortcut: UTC days, as the seller dashboard.
 */
export async function adminDashboard(
  days: 7 | 30,
  now = new Date(),
): Promise<AdminDashboard> {
  const today = Date.parse(dayOf(now));
  const start = new Date(today - (days - 1) * DAY);
  const before = new Date(start.getTime() - days * DAY);
  const vendora = await Store.findOne({ isPlatform: true })
    .select("_id")
    .lean();
  const isVendora = { $eq: ["$storeId", vendora?._id ?? null] };
  const sold = { $subtract: ["$subtotal", "$sellerDiscount"] };
  const match = (from: Date) => ({
    $match: {
      status: trusted({ $in: [...SOLD] }),
      createdAt: trusted({ $gte: from }),
    },
  });

  const [settings, byDay, top, newUsers, newSellers] = await Promise.all([
    readSettings(),
    Shipment.aggregate<Day>([
      match(before),
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          sales: { $sum: sold },
          orders: { $addToSet: "$orderId" },
          commissions: { $sum: "$commission" },
          vendoraSales: { $sum: { $cond: [isVendora, sold, 0] } },
          shipping: { $sum: "$shippingFee" },
          platformDiscounts: { $sum: "$platformDiscount" },
        },
      },
    ]),
    Shipment.aggregate<{
      _id: Types.ObjectId;
      sales: number;
      commission: number;
    }>([
      match(start),
      {
        $group: {
          _id: "$storeId",
          sales: { $sum: sold },
          commission: { $sum: "$commission" },
        },
      },
      { $sort: { sales: -1, _id: 1 } },
      { $limit: TOP_STORES },
    ]),
    User.countDocuments({ createdAt: trusted({ $gte: start }) }),
    Store.countDocuments({
      isPlatform: false,
      createdAt: trusted({ $gte: start }),
    }),
  ]);

  const firstDay = dayOf(start);
  const current = byDay.filter((d) => d._id >= firstDay);
  const sum = (of: Day[], key: Exclude<keyof Day, "_id" | "orders">) =>
    of.reduce((total, d) => total + d[key], 0);
  const sums = new Map(byDay.map((d) => [d._id, d]));
  const revenue = {
    commissions: sum(current, "commissions"),
    vendoraSales: sum(current, "vendoraSales"),
    shipping: sum(current, "shipping"),
    platformDiscounts: sum(current, "platformDiscounts"),
  };
  const stores = await Store.find({
    _id: trusted({ $in: top.map((s) => s._id) }),
  })
    .select("name slug logo isPlatform status")
    .lean();

  return {
    days,
    commissionRate: settings.commissionRate,
    kpis: {
      gmv: sum(current, "sales"),
      previousGmv: sum(
        byDay.filter((d) => d._id < firstDay),
        "sales",
      ),
      revenue:
        revenue.commissions +
        revenue.vendoraSales +
        revenue.shipping -
        revenue.platformDiscounts,
      commissions: revenue.commissions,
      // An order with two stores is one order.
      orders: new Set(current.flatMap((d) => d.orders.map(String))).size,
      newUsers,
      newSellers,
    },
    chart: Array.from({ length: days }, (_, i) => {
      const date = dayOf(new Date(start.getTime() + i * DAY));
      const d = sums.get(date);
      return { date, sales: d?.sales ?? 0, orders: d?.orders.length ?? 0 };
    }),
    revenue,
    topStores: top.flatMap((s) => {
      const store = stores.find((x) => x._id.equals(s._id));
      return store
        ? [
            {
              id: store._id.toHexString(),
              name: store.name,
              slug: store.slug,
              logo: store.logo ?? null,
              isPlatform: store.isPlatform,
              status: store.status,
              sales: s.sales,
              commission: s.commission,
            },
          ]
        : [];
    }),
  };
}

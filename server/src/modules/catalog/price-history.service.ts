import { trusted, Types } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { Store } from "../stores/store.model.js";
import { Offer } from "./offer.model.js";
import { PricePoint } from "./price-point.model.js";
import { priceAt } from "./product-card.service.js";
import type { PublicPriceHistory } from "./product-detail.types.js";
import { Product } from "./product.model.js";
import { Variant } from "./variant.model.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** What a product's variants cost now, as the buy box counts it: the lowest
 * price in stock at an open store. */
async function pricesNow(productId: Types.ObjectId, now: Date) {
  const [offers, stores] = await Promise.all([
    Offer.find({ productId, status: "active", stock: trusted({ $gt: 0 }) })
      .select("variantId storeId price salePrice saleStartsAt saleEndsAt")
      .lean(),
    Store.find({ status: "active" }).select("_id").lean(),
  ]);
  const open = new Set(stores.map((s) => String(s._id)));
  return Map.groupBy(
    offers
      .filter((o) => open.has(String(o.storeId)))
      .map((o) => {
        const price = priceAt(now, o);
        return {
          variantId: String(o.variantId),
          price,
          saleEndsAt: price < o.price ? o.saleEndsAt! : null,
        };
      }),
    (o) => o.variantId,
  );
}

/** Keeps today's lowest price of each variant (PRD §3.21). Call it when an
 * offer's price changes too. */
export async function recordPrices(productId: Types.ObjectId): Promise<void> {
  const now = new Date();
  const day = dayOf(now.getTime());
  const prices = await pricesNow(productId, now);
  if (prices.size === 0) return;
  await PricePoint.bulkWrite(
    [...prices].map(([id, offers]) => ({
      updateOne: {
        filter: { variantId: new Types.ObjectId(id), day },
        update: {
          $min: { minPrice: Math.min(...offers.map((o) => o.price)) },
          $setOnInsert: { productId, date: new Date(day) },
        },
        upsert: true,
      },
    })),
  );
}

/** A variant's lowest price on the days it was seen. It starts with the price
 * of the range's first day, when known, and ends with today's price now,
 * unless it is sold out. */
export async function priceHistory(
  id: string,
  variantId: string,
  days: number,
): Promise<{ history: PublicPriceHistory; saleEndsAt: string | null }> {
  const productId = new Types.ObjectId(id);
  const [product, variant] = await Promise.all([
    Product.exists({ _id: productId, status: "approved" }),
    Variant.exists({ _id: new Types.ObjectId(variantId), productId }),
  ]);
  if (!product || !variant) throw new NotFoundError("Product not found");

  const now = new Date();
  const today = dayOf(now.getTime());
  const from = dayOf(now.getTime() - days * DAY_MS);
  const [stored, prices] = await Promise.all([
    PricePoint.find({ variantId: variant._id }).sort({ day: 1 }).lean(),
    pricesNow(productId, now),
  ]);
  const seen = stored.map((p) => ({ day: p.day, price: p.minPrice }));
  const points = seen.filter((p) => p.day >= from);
  const before = seen.findLast((p) => p.day < from);
  if (before && points[0]?.day !== from) {
    points.unshift({ day: from, price: before.price });
  }

  const offers = prices.get(variantId.toLowerCase()) ?? [];
  if (offers.length > 0) {
    if (points.at(-1)?.day === today) points.pop();
    points.push({
      day: today,
      price: Math.min(...offers.map((o) => o.price)),
    });
  }
  const ends = offers.flatMap((o) => o.saleEndsAt?.toISOString() ?? []).sort();
  return { history: { points }, saleEndsAt: ends[0] ?? null };
}

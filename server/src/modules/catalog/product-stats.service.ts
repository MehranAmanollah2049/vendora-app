import { trusted, type ClientSession, type Types } from "mongoose";

import { Review } from "../reviews/review.model.js";
import { Offer } from "./offer.model.js";
import { priceAt } from "./product-card.service.js";
import { Product } from "./product.model.js";

// A product's cached stats (PRD §4.5). Each function belongs in the
// transaction of the change it follows, after that change. All of them keep
// Mongoose's new `updatedAt`: two changes of one product at once then always
// write the same document, so one of them retries and neither result is stale.

/** After an offer was added, changed or removed, or its stock moved. */
export async function refreshOfferStats(
  productId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const now = new Date();
  const offers = await Offer.find({
    productId,
    status: "active",
    stock: trusted({ $gt: 0 }),
  })
    .select("storeId price salePrice saleStartsAt saleEndsAt")
    .session(session)
    .lean();
  const prices = offers.map((o) => priceAt(now, o));
  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        "stats.minPrice": prices.length ? Math.min(...prices) : null,
        "stats.maxDiscountPct": Math.max(
          0,
          ...offers.map((o, i) =>
            Math.round(((o.price - prices[i]!) / o.price) * 100),
          ),
        ),
        "stats.inStock": offers.length > 0,
        "stats.sellerCount": new Set(offers.map((o) => String(o.storeId))).size,
      },
    },
    { session },
  );
}

/** After a review was approved, or an approved one changed or left. */
export async function refreshRating(
  productId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  const [rated] = await Review.aggregate<{ avg: number; count: number }>([
    { $match: { productId, status: "approved" } },
    { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]).session(session);
  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        "stats.ratingAvg": Math.round((rated?.avg ?? 0) * 100) / 100,
        "stats.ratingCount": rated?.count ?? 0,
      },
    },
    { session },
  );
}

/** After an order was paid. Added up, not counted again: the demo's sales
 * have no orders behind them. */
export async function addSales(
  productId: Types.ObjectId,
  quantity: number,
  session: ClientSession,
): Promise<void> {
  await Product.updateOne(
    { _id: productId },
    { $inc: { "stats.salesCount": quantity } },
    { session },
  );
}

import { trusted, Types } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { cardOffers, productCards } from "../catalog/product-card.service.js";
import { Product } from "../catalog/product.model.js";
import type { PublicVisit } from "./visit.types.js";
import { Visit } from "./visit.model.js";

const KEPT = 20;

/** Opening a product again moves it to the front. */
export async function recordVisit(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  const productId = new Types.ObjectId(id);
  const product = await Product.exists({ _id: productId, status: "approved" });
  if (!product) throw new NotFoundError();

  await Visit.updateOne(
    { userId, productId },
    { $set: { visitedAt: new Date() } },
    { upsert: true },
  );
  const old = await Visit.find({ userId })
    .sort({ visitedAt: -1, _id: -1 })
    .skip(KEPT)
    .select("_id")
    .lean();
  if (old.length > 0) {
    await Visit.deleteMany({ _id: trusted({ $in: old.map((v) => v._id) }) });
  }
}

/** The newest first, as product cards. At most 20, so never paged. */
export async function listVisits(
  userId: Types.ObjectId,
  locale: Locale,
): Promise<PublicVisit[]> {
  const visits = await Visit.find({ userId })
    .sort({ visitedAt: -1, _id: -1 })
    .limit(KEPT)
    .lean();
  const offers = await cardOffers(visits.map((v) => v.productId));
  const cards = await productCards(offers, locale);
  return cards.map((card) => ({
    ...card,
    visitedAt: visits
      .find((v) => v.productId.toHexString() === card.id)!
      .visitedAt.toISOString(),
  }));
}

/** Removing one that isn't there is not an error: the list ends the same. */
export async function removeVisit(
  userId: Types.ObjectId,
  productId: string,
): Promise<void> {
  await Visit.deleteOne({ userId, productId: new Types.ObjectId(productId) });
}

export async function clearVisits(userId: Types.ObjectId): Promise<void> {
  await Visit.deleteMany({ userId });
}

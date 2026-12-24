// Closing a store (PRD §4.23): the store and what only it owns leave the
// site; orders, shipments and the ledger stay as history. The admin's
// approval (10I) and auto-process (11C) both call `closeStore`.
import { trusted, type ClientSession, type Types } from "mongoose";

import { ConflictError } from "../../lib/errors.js";
import { Cart } from "../cart/cart.model.js";
import { OfferTrash } from "../catalog/offer-trash.model.js";
import { Offer } from "../catalog/offer.model.js";
import { PricePoint } from "../catalog/price-point.model.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { Product } from "../catalog/product.model.js";
import { Suggestion } from "../catalog/suggestion.model.js";
import { Variant } from "../catalog/variant.model.js";
import { DiscountCode } from "../discounts/discount-code.model.js";
import { FavoriteList } from "../lists/list.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { Answer } from "../questions/answer.model.js";
import { Question } from "../questions/question.model.js";
import { Report } from "../reviews/report.model.js";
import { Review } from "../reviews/review.model.js";
import { Vote } from "../reviews/vote.model.js";
import { User } from "../users/user.model.js";
import { Visit } from "../visits/visit.model.js";
import { StoreLike } from "./store-like.model.js";
import { Store } from "./store.model.js";

const ENDED = ["delivered", "cancelled"] as const;

/** Shipments the store still has to finish. */
export const openShipments = (storeId: Types.ObjectId) =>
  Shipment.countDocuments({ storeId, status: trusted({ $nin: ENDED }) });

/**
 * Deletes the store, its offers, codes, likes, reports and suggestions, and
 * every product it sent that no other store sells (with its variants, price
 * history, reviews, Q&A, votes, and list and visit entries); unsets its
 * owner's `storeId`. `409 STORE_BUSY` while a shipment is still open.
 * shortcut: the store's available balance stays in its account; pay it out
 * as a simulated withdrawal once the owner decides (PRD §4.23 open question).
 */
export async function closeStore(
  storeId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  if (await openShipments(storeId).session(session)) {
    throw new ConflictError(
      "STORE_BUSY",
      "The store still has shipments to finish",
    );
  }
  const store = await Store.findById(storeId)
    .select("ownerId")
    .session(session)
    .lean();
  if (!store) return;

  const offers = await Offer.find({ storeId })
    .select("productId")
    .session(session)
    .lean();
  const offerIds = offers.map((o) => o._id);
  const sent = await Product.find({ "createdBy.storeId": storeId })
    .select("_id")
    .session(session)
    .lean();
  const sold = new Set(
    (
      await Offer.distinct("productId", {
        productId: trusted({ $in: sent.map((p) => p._id) }),
        storeId: trusted({ $ne: storeId }),
      }).session(session)
    ).map(String),
  );
  const gone = sent.map((p) => p._id).filter((id) => !sold.has(String(id)));
  const inGone = trusted({ $in: gone });

  const [reviews, questions] = await Promise.all([
    Review.distinct("_id", { productId: inGone }).session(session),
    Question.distinct("_id", { productId: inGone }).session(session),
  ]);
  const answers = await Answer.distinct("_id", {
    questionId: trusted({ $in: questions }),
  }).session(session);
  const posts = [...reviews, ...questions, ...answers];

  const opts = { session };
  await Offer.deleteMany({ storeId }, opts);
  await OfferTrash.deleteMany({ storeId }, opts);
  await DiscountCode.deleteMany({ storeId }, opts);
  await StoreLike.deleteMany({ storeId }, opts);
  await Report.deleteMany({ storeId }, opts);
  await Suggestion.deleteMany({ storeId }, opts);
  await Cart.updateMany(
    {},
    { $pull: { items: { offerId: trusted({ $in: offerIds }) } } },
    opts,
  );
  await Product.deleteMany({ _id: inGone }, opts);
  await Variant.deleteMany({ productId: inGone }, opts);
  await PricePoint.deleteMany({ productId: inGone }, opts);
  await Review.deleteMany({ productId: inGone }, opts);
  await Question.deleteMany({ productId: inGone }, opts);
  await Answer.deleteMany({ _id: trusted({ $in: answers }) }, opts);
  await Vote.deleteMany({ targetId: trusted({ $in: posts }) }, opts);
  await Report.deleteMany({ targetId: trusted({ $in: posts }) }, opts);
  await Visit.deleteMany({ productId: inGone }, opts);
  await FavoriteList.updateMany(
    {},
    { $pull: { items: { productId: inGone } } },
    opts,
  );
  await Store.deleteOne({ _id: storeId }, opts);
  if (store.ownerId) {
    await User.updateOne(
      { _id: store.ownerId, storeId },
      { $set: { storeId: null } },
      opts,
    );
  }
  // The products other stores still sell lose this store's offers.
  const kept = [...new Set(offers.map((o) => String(o.productId)))].filter(
    (id) => !gone.some((g) => String(g) === id),
  );
  for (const id of kept) {
    const product = offers.find((o) => String(o.productId) === id)!.productId;
    await refreshOfferStats(product, session);
  }
}

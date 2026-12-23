import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { wordPatterns } from "../../lib/search.js";
import { Offer, type OfferFields } from "../catalog/offer.model.js";
import { sellerStock } from "../catalog/offer-stock.service.js";
import { recordPrices } from "../catalog/price-history.service.js";
import { priceAt } from "../catalog/product-card.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { Product } from "../catalog/product.model.js";
import { describeVariants } from "../catalog/variant-label.service.js";
import { LOW_STOCK } from "./dashboard.service.js";
import type {
  BulkOffersInput,
  OfferPatch,
  OffersQuery,
  OfferTab,
} from "./seller.schemas.js";
import type { OfferCounts, SellerOffer } from "./seller.types.js";

export const OFFERS_PER_PAGE = 20;
const DAY = 86_400_000;

/** Units nobody holds. */
const LEFT = { $subtract: ["$stock", "$reserved"] };
const IS_ACTIVE = { $eq: ["$status", "active"] };
const IS_LOW = {
  $and: [IS_ACTIVE, { $gte: [LEFT, 1] }, { $lte: [LEFT, LOW_STOCK] }],
};
const IS_OUT = { $lte: [LEFT, 0] };

const TAB_FILTERS: Record<OfferTab, object> = {
  all: {},
  active: { status: "active" },
  paused: { status: "paused" },
  low: { $expr: trusted(IS_LOW) },
  out: { $expr: trusted(IS_OUT) },
};

/** The rows as My offers shows them. */
async function viewOffers(
  offers: OfferFields[],
  locale: Locale,
): Promise<SellerOffer[]> {
  const products = await Product.find({
    _id: trusted({ $in: offers.map((o) => o.productId) }),
  })
    .select("slug title images categoryId variantAxes")
    .lean();
  const entries = offers.flatMap((offer) => {
    const product = products.find((p) => p._id.equals(offer.productId));
    return product ? [{ offer, product }] : [];
  });
  const describe = await describeVariants(entries, locale);
  const now = new Date();
  return entries.map(({ offer: o, product }) => {
    const { label, hex, image } = describe(o, product);
    const onSale = priceAt(now, o) !== o.price;
    return {
      id: o._id.toHexString(),
      product: {
        id: product._id.toHexString(),
        slug: product.slug,
        title: localize(product.title, locale),
        image,
      },
      variant: { label, hex },
      price: o.price,
      salePrice: onSale ? o.salePrice! : null,
      saleEndsAt: onSale ? o.saleEndsAt!.toISOString() : null,
      stock: o.stock,
      reserved: o.reserved,
      warrantyMonths: o.warranty.months,
      shipsInDays: o.shipsInDays,
      // The note is kept as typed, under `en` (see `createOffers`).
      note: o.note?.en ?? null,
      status: o.status,
    };
  });
}

/** One page of the store's offers in a tab, newest first, optionally only
 * those whose product title has every word of `q`, with every tab's count
 * (PRD §12.7). */
export async function listOffers(
  storeId: Types.ObjectId,
  { tab, q, page }: OffersQuery,
  locale: Locale,
): Promise<{ data: SellerOffer[]; total: number; counts: OfferCounts }> {
  let productIds: Types.ObjectId[] | undefined;
  if (q) {
    const mine = await Offer.distinct("productId", { storeId });
    const found = await Product.find({
      _id: trusted({ $in: mine }),
      searchText: trusted({ $all: wordPatterns(q) }),
    })
      .select("_id")
      .lean();
    productIds = found.map((p) => p._id);
  }
  const filter = {
    storeId,
    ...TAB_FILTERS[tab],
    ...(productIds && { productId: trusted({ $in: productIds }) }),
  };
  const [offers, total, [counted]] = await Promise.all([
    Offer.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * OFFERS_PER_PAGE)
      .limit(OFFERS_PER_PAGE)
      .lean(),
    Offer.countDocuments(filter),
    Offer.aggregate<OfferCounts>([
      { $match: { storeId } },
      {
        $group: {
          _id: null,
          all: { $sum: 1 },
          active: { $sum: { $cond: [IS_ACTIVE, 1, 0] } },
          paused: { $sum: { $cond: [{ $eq: ["$status", "paused"] }, 1, 0] } },
          low: { $sum: { $cond: [IS_LOW, 1, 0] } },
          out: { $sum: { $cond: [IS_OUT, 1, 0] } },
        },
      },
      { $project: { _id: 0 } },
    ]),
  ]);
  return {
    data: await viewOffers(offers, locale),
    total,
    counts: counted ?? { all: 0, active: 0, paused: 0, low: 0, out: 0 },
  };
}

async function ownOffer(storeId: Types.ObjectId, id: string) {
  const offer = await Offer.findOne({ _id: id, storeId }).lean();
  if (!offer) throw new NotFoundError("Offer not found");
  return offer;
}

/** After an offer changed or left: the product's cached stats in the
 * transaction, today's price point after it (5A.2, 5B). */
function refreshProducts(
  productIds: Types.ObjectId[],
  session: Parameters<typeof refreshOfferStats>[1],
) {
  const unique = [
    ...new Map(productIds.map((id) => [id.toHexString(), id])).values(),
  ];
  return Promise.all(
    unique.map(async (id) => {
      await refreshOfferStats(id, session);
      afterCommit(session, "record prices", () => recordPrices(id));
    }),
  );
}

/**
 * Edits one of the store's offers (PRD §4.3): only the fields sent change.
 * A new or changed sale price starts a new sale (its sold count back at 0);
 * stock never goes below what unpaid orders hold; an offer in review can't
 * be paused or resumed.
 */
export async function updateOffer(
  storeId: Types.ObjectId,
  id: string,
  patch: OfferPatch,
  locale: Locale,
): Promise<SellerOffer> {
  const offer = await ownOffer(storeId, id);
  if (patch.status && offer.status === "pending") {
    throw new ConflictError("CONFLICT", "This offer is in review");
  }
  const now = new Date();
  const price = patch.price ?? offer.price;
  const running = priceAt(now, offer) !== offer.price;
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};

  if (patch.price !== undefined) $set.price = patch.price;
  if (patch.salePrice === null) {
    Object.assign($unset, {
      salePrice: 1,
      saleStartsAt: 1,
      saleEndsAt: 1,
      saleSold: 1,
      saleRepeats: 1,
    });
  } else if (patch.salePrice !== undefined) {
    if (patch.salePrice >= price) {
      throw new ValidationError({ salePrice: "Lower than the price" });
    }
    if (patch.saleEndsAt && patch.saleEndsAt.getTime() <= now.getTime()) {
      throw new ValidationError({ saleEndsAt: "Pick a day after today" });
    }
    const same = running && offer.salePrice === patch.salePrice;
    if (!same) {
      Object.assign($set, {
        salePrice: patch.salePrice,
        saleStartsAt: now,
        saleSold: 0,
      });
      $unset.saleRepeats = 1;
    }
    $set.saleEndsAt =
      patch.saleEndsAt ??
      (same ? offer.saleEndsAt : new Date(now.getTime() + 7 * DAY));
  } else if (running && offer.salePrice! >= price) {
    throw new ValidationError({ price: "Higher than the sale price" });
  }
  if (patch.warrantyMonths !== undefined) {
    $set["warranty.months"] = patch.warrantyMonths;
  }
  if (patch.shipsInDays !== undefined) $set.shipsInDays = patch.shipsInDays;
  if (patch.note === null || patch.note === "") $unset.note = 1;
  else if (patch.note !== undefined) $set.note = { en: patch.note };
  if (patch.status) $set.status = patch.status;

  const stock =
    patch.stock !== undefined
      ? sellerStock({ stock: patch.stock })
      : patch.stockBy !== undefined
        ? sellerStock({ by: patch.stockBy })
        : null;
  const update = {
    ...(Object.keys($set).length || stock?.update.$set
      ? { $set: { ...$set, ...stock?.update.$set } }
      : {}),
    ...(Object.keys($unset).length && { $unset }),
    ...(stock?.update.$inc && { $inc: stock.update.$inc }),
  };
  if (Object.keys(update).length === 0) {
    return (await viewOffers([offer], locale))[0]!;
  }

  await inTransaction(async (session) => {
    const { matchedCount } = await Offer.updateOne(
      { _id: offer._id, storeId, ...stock?.filter },
      update,
      { session },
    );
    if (matchedCount === 0) {
      throw new ConflictError(
        "CONFLICT",
        "Unpaid orders hold more than that, try a higher number",
      );
    }
    await refreshProducts([offer.productId], session);
  });
  return (await viewOffers([await ownOffer(storeId, id)], locale))[0]!;
}

/** Deletes one of the store's offers, unless unpaid orders hold some of it
 * (PRD §4.3): those are paused instead, by the seller. */
export async function deleteOffer(
  storeId: Types.ObjectId,
  id: string,
): Promise<void> {
  const offer = await ownOffer(storeId, id);
  await inTransaction(async (session) => {
    const { deletedCount } = await Offer.deleteOne(
      { _id: offer._id, storeId, reserved: 0 },
      { session },
    );
    if (deletedCount === 0) {
      throw new ConflictError(
        "CONFLICT",
        "A buyer is paying for it right now. Pause it instead",
      );
    }
    await refreshProducts([offer.productId], session);
  });
}

/** Pause, resume or delete many of the store's offers at once; others'
 * ids are left out. Offers in review are skipped by pause and resume, and
 * a held offer is paused instead of deleted. */
export async function bulkOffers(
  storeId: Types.ObjectId,
  { ids, action }: BulkOffersInput,
): Promise<{ changed: number; paused: number }> {
  const filter = { _id: trusted({ $in: ids }), storeId };
  return inTransaction(async (session) => {
    const offers = await Offer.find(filter)
      .select("productId")
      .session(session)
      .lean();
    let changed: number;
    let paused = 0;
    if (action === "delete") {
      paused = (
        await Offer.updateMany(
          { ...filter, reserved: trusted({ $gt: 0 }), status: "active" },
          { $set: { status: "paused" } },
          { session },
        )
      ).modifiedCount;
      changed = (
        await Offer.deleteMany({ ...filter, reserved: 0 }, { session })
      ).deletedCount;
    } else {
      const [from, to] =
        action === "pause"
          ? (["active", "paused"] as const)
          : (["paused", "active"] as const);
      changed = (
        await Offer.updateMany(
          { ...filter, status: from },
          { $set: { status: to } },
          { session },
        )
      ).modifiedCount;
    }
    await refreshProducts(
      offers.map((o) => o.productId),
      session,
    );
    return { changed, paused };
  });
}

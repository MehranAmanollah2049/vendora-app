import { trusted } from "mongoose";

import type { Locale } from "../../lib/locale.js";
import { Offer, SALE_PERCENT, withAvailable } from "./offer.model.js";
import { productCards } from "./product-card.service.js";
import type { DealOffer, PublicDealCard } from "./product-card.types.js";

/** A sale that ends within this is a flash deal: its countdown stays in
 * small hours, never "130:00:00" (owner, 2026-12-29). */
export const DEAL_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Starts the repeating sales that ended again, so the demo shop never runs
 * out of deals (owner, 2026-12-20). Whole windows are added to the old end: the
 * sales stay spread out, and two requests at once write the same.
 * shortcut: done when deals are read, move it to a job once jobs exist. */
async function renewSales(now: Date) {
  await Offer.updateMany(
    { saleRepeats: true, saleEndsAt: trusted({ $lte: now }) },
    [
      {
        $set: {
          saleSold: 0,
          saleEndsAt: {
            $add: [
              "$saleEndsAt",
              {
                $multiply: [
                  DEAL_WINDOW_MS,
                  {
                    $add: [
                      1,
                      {
                        $floor: {
                          $divide: [
                            { $subtract: [now, "$saleEndsAt"] },
                            DEAL_WINDOW_MS,
                          ],
                        },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        // Not `now`: a request a moment older would miss the sale.
        $set: { saleStartsAt: { $subtract: ["$saleEndsAt", DEAL_WINDOW_MS] } },
      },
    ],
    { updatePipeline: true },
  );
}

/** How much of what a sale started with is gone, 0–99: there is stock left. */
export const soldPercent = (sold: number, stock: number) =>
  Math.floor((100 * sold) / (sold + stock));

/** The flash deals (PRD §12.11): offers in stock on a sale that ends within
 * 24 hours, the biggest discount first; one per product. */
export async function dealOffers(now: Date): Promise<DealOffer[]> {
  await renewSales(now);
  return Offer.aggregate<DealOffer>([
    {
      $match: {
        status: "active",
        ...withAvailable(),
        salePrice: { $gt: 0 },
        saleStartsAt: { $lte: now },
        saleEndsAt: {
          $gt: now,
          $lte: new Date(now.getTime() + DEAL_WINDOW_MS),
        },
      },
    },
    {
      $set: {
        discountPct: SALE_PERCENT,
        stock: { $subtract: ["$stock", "$reserved"] },
      },
    },
    { $sort: { discountPct: -1, salePrice: 1, _id: 1 } },
    {
      $group: {
        _id: "$productId",
        offer: { $first: "$$ROOT" },
        offerIds: { $push: "$_id" },
      },
    },
    {
      $lookup: {
        from: "products",
        localField: "_id",
        foreignField: "_id",
        as: "product",
      },
    },
    { $match: { "product.status": "approved" } },
    { $sort: { "offer.discountPct": -1, "offer.saleEndsAt": 1, _id: 1 } },
    {
      $project: {
        _id: 0,
        productId: "$_id",
        offerIds: 1,
        price: "$offer.salePrice",
        oldPrice: "$offer.price",
        discountPct: "$offer.discountPct",
        stock: "$offer.stock",
        // Of what the sale started with. `stock` is above 0 here.
        soldPct: {
          $floor: {
            $multiply: [
              100,
              {
                $divide: [
                  { $ifNull: ["$offer.saleSold", 0] },
                  {
                    $add: [{ $ifNull: ["$offer.saleSold", 0] }, "$offer.stock"],
                  },
                ],
              },
            ],
          },
        },
        saleEndsAt: "$offer.saleEndsAt",
      },
    },
  ]);
}

/** When the first of them ends; `null` without any. */
export function nextEnd(deals: DealOffer[]): string | null {
  if (deals.length === 0) return null;
  const ends = deals.map((d) => d.saleEndsAt.getTime());
  return new Date(Math.min(...ends)).toISOString();
}

/** `productCards` with what only a deal shows. */
export async function dealCards(
  deals: DealOffer[],
  locale: Locale,
): Promise<PublicDealCard[]> {
  const dealOf = new Map(deals.map((d) => [d.productId.toHexString(), d]));
  return (await productCards(deals, locale)).map((card) => {
    const { soldPct, saleEndsAt } = dealOf.get(card.id)!;
    return { ...card, soldPct, saleEndsAt: saleEndsAt.toISOString() };
  });
}

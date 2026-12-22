import type { ClientSession, Types } from "mongoose";

import { Offer, withAvailable, type OfferFields } from "./offer.model.js";
import { priceAt } from "./product-card.service.js";

// The only place that moves stock (PRD §4.9). Each function belongs in the
// transaction of the order it is for.

type Held = { offerId: Types.ObjectId; qty: number; saleStartsAt?: Date };

/** Holds `qty` units for an unpaid order. `false`, and nothing held, when
 * there are fewer left or the offer isn't sold at `offer`'s price any more. */
export async function reserveStock(
  offer: OfferFields,
  qty: number,
  now: Date,
  session: ClientSession,
): Promise<{ saleStartsAt?: Date } | false> {
  const onSale = priceAt(now, offer) !== offer.price;
  const { matchedCount } = await Offer.updateOne(
    {
      _id: offer._id,
      status: "active",
      price: offer.price,
      // `null` also finds an offer without one.
      salePrice: offer.salePrice ?? null,
      saleStartsAt: offer.saleStartsAt ?? null,
      saleEndsAt: offer.saleEndsAt ?? null,
      ...withAvailable(qty),
    },
    { $inc: { reserved: qty, ...(onSale && { saleSold: qty }) } },
    { session },
  );
  if (matchedCount === 0) return false;
  return onSale ? { saleStartsAt: offer.saleStartsAt! } : {};
}

/** Gives back what an unpaid order held. */
export async function releaseStock(
  { offerId, qty, saleStartsAt }: Held,
  session: ClientSession,
): Promise<void> {
  await Offer.updateOne(
    { _id: offerId },
    { $inc: { reserved: -qty } },
    { session },
  );
  if (!saleStartsAt) return;
  // Not when another sale has started since: that one never counted them.
  await Offer.updateOne(
    { _id: offerId, saleStartsAt },
    { $inc: { saleSold: -qty } },
    { session },
  );
}

/** What an unpaid order held is sold once it is paid. */
export async function sellStock(
  { offerId, qty }: Held,
  session: ClientSession,
): Promise<void> {
  await Offer.updateOne(
    { _id: offerId },
    { $inc: { stock: -qty, reserved: -qty } },
    { session },
  );
}

/** What a paid shipment sold goes back on sale once it is cancelled. */
export async function restock(
  { offerId, qty, saleStartsAt }: Held,
  session: ClientSession,
): Promise<void> {
  await Offer.updateOne(
    { _id: offerId },
    { $inc: { stock: qty } },
    { session },
  );
  if (!saleStartsAt) return;
  // Not when another sale has started since: that one never counted them.
  await Offer.updateOne(
    { _id: offerId, saleStartsAt },
    { $inc: { saleSold: -qty } },
    { session },
  );
}

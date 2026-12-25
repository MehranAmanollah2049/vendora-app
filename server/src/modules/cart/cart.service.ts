import { Types } from "mongoose";

import { ConflictError, NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { priceAt } from "../catalog/product-card.service.js";
import {
  dropSavedOffer,
  saveOffer,
  savedOffers,
} from "../lists/list.service.js";
import { cartLines, discountOf } from "../discounts/discount.service.js";
import { offersOf, viewCart } from "./cart-view.service.js";
import { MAX_LINES, MAX_QTY } from "./cart.limits.js";
import { Cart } from "./cart.model.js";
import type { GuestCartBody } from "./cart.schemas.js";
import type { CartItem, PublicCart, PublicDiscount } from "./cart.types.js";

const TRIES = 5;

/** Writes what `edit` makes of the lines, starting over when another change
 * came in between, so none is lost. */
async function change(
  userId: Types.ObjectId,
  edit: (items: CartItem[]) => CartItem[],
): Promise<void> {
  for (let i = 0; i < TRIES; i++) {
    // An upsert always finds one.
    const cart = (await Cart.findOneAndUpdate(
      { userId },
      { $setOnInsert: { items: [], version: 0 } },
      { upsert: true, returnDocument: "after", lean: true },
    ))!;
    const { matchedCount } = await Cart.updateOne(
      { userId, version: cart.version },
      { $set: { items: edit(cart.items) }, $inc: { version: 1 } },
    );
    if (matchedCount === 1) return;
  }
  throw new ConflictError("CONFLICT", "Your cart is changing. Try again");
}

/** `items` with more of an offer, at most `max`, at the price it has now. */
function withMore(items: CartItem[], more: CartItem, max: number) {
  const at = items.findIndex((i) => i.offerId.equals(more.offerId));
  const qty = Math.min((items[at]?.qty ?? 0) + more.qty, Math.max(1, max));
  return at === -1
    ? [...items, { ...more, qty }]
    : items.with(at, { ...more, qty });
}

export async function getCart(
  userId: Types.ObjectId,
  locale: Locale,
): Promise<PublicCart> {
  const [cart, saved] = await Promise.all([
    Cart.findOne({ userId }).lean(),
    savedOffers(userId),
  ]);
  return viewCart(cart?.items ?? [], saved, locale);
}

/** A guest's cart, the same way. Nothing is stored. */
export const previewCart = (
  { items }: GuestCartBody,
  locale: Locale,
): Promise<PublicCart> => viewCart(items.map(fromGuest), [], locale);

const fromGuest = (item: GuestCartBody["items"][number]): CartItem => ({
  ...item,
  offerId: new Types.ObjectId(item.offerId),
});

export async function addItem(
  userId: Types.ObjectId,
  id: string,
  qty: number,
): Promise<void> {
  const found = (await offersOf([new Types.ObjectId(id)])).get(
    id.toLowerCase(),
  );
  if (!found) throw new NotFoundError();
  if (found.stock === 0) {
    throw new ConflictError("OUT_OF_STOCK", "This item is out of stock");
  }
  const { offer, stock } = found;
  const line = { offerId: offer._id, qty, price: priceAt(new Date(), offer) };
  await change(userId, (items) => {
    const next = withMore(items, line, Math.min(stock, MAX_QTY));
    if (next.length > MAX_LINES) {
      throw new ConflictError("CONFLICT", "Your cart is full");
    }
    return next;
  });
}

/** The read caps it by what is left. */
export async function setQty(
  userId: Types.ObjectId,
  offerId: string,
  qty: number,
): Promise<void> {
  await change(userId, (items) => {
    const at = items.findIndex((i) => i.offerId.equals(offerId));
    if (at === -1) throw new NotFoundError();
    return items.with(at, { ...items[at]!, qty });
  });
}

/** Idempotent. */
export const removeItem = (
  userId: Types.ObjectId,
  offerId: string,
): Promise<void> =>
  change(userId, (items) => items.filter((i) => !i.offerId.equals(offerId)));

/** A guest's cart joins theirs at sign-in: the same offers add up, and what
 * doesn't fit in 50 lines is left out (PRD §4.8). */
export async function mergeCart(
  userId: Types.ObjectId,
  body: GuestCartBody,
): Promise<void> {
  const guest = body.items.map(fromGuest);
  const found = await offersOf(guest.map((i) => i.offerId));
  await change(userId, (items) =>
    guest
      .reduce((all, item) => {
        const offer = found.get(item.offerId.toHexString());
        if (!offer) return all;
        return withMore(all, item, Math.min(offer.stock, MAX_QTY));
      }, items)
      .slice(0, MAX_LINES),
  );
}

/** Out of the cart, into Favorites, which remembers the offer (PRD §4.8). */
export async function saveForLater(
  userId: Types.ObjectId,
  id: string,
): Promise<void> {
  const cart = await Cart.findOne({ userId }).lean();
  const item = cart?.items.find((i) => i.offerId.equals(id));
  const found = item && (await offersOf([item.offerId])).get(id.toLowerCase());
  if (!found) throw new NotFoundError();
  // Saved first: a failure in between leaves it in both, never in neither.
  await saveOffer(userId, found.product._id, item.offerId);
  await removeItem(userId, id);
}

export async function moveToCart(
  userId: Types.ObjectId,
  id: string,
  qty: number,
): Promise<void> {
  await addItem(userId, id, qty);
  await dropSavedOffer(userId, new Types.ObjectId(id));
}

/** What a code would take off the cart. Nothing is stored: checkout checks the
 * code again. */
export async function discountCart(
  userId: Types.ObjectId,
  text: string,
): Promise<PublicDiscount> {
  const items = (await Cart.findOne({ userId }).lean())?.items ?? [];
  const [cart, offers] = await Promise.all([
    viewCart(items, [], "en"),
    offersOf(items.map((i) => i.offerId)),
  ]);
  const { code, amount, itemCount, storeName } = await discountOf(
    text,
    userId,
    cartLines(cart),
    offers,
  );
  return {
    code: code.code,
    amount,
    type: code.type,
    value: code.value,
    maxDiscount: code.type === "percent" ? (code.maxDiscount ?? null) : null,
    itemCount,
    storeName,
  };
}

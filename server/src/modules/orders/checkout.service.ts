import { Types, type ClientSession } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { Address } from "../addresses/address.model.js";
import { offersOf, viewCart } from "../cart/cart-view.service.js";
import { Cart } from "../cart/cart.model.js";
import { getCart } from "../cart/cart.service.js";
import type { PublicCart } from "../cart/cart.types.js";
import { reserveStock } from "../catalog/offer-stock.service.js";
import { priceAt } from "../catalog/product-card.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { readSettings } from "../settings/settings.service.js";
import {
  cartLines,
  claimCode,
  discountOf,
} from "../discounts/discount.service.js";
import { Order, type OrderFields } from "./order.model.js";
import type { CheckoutBody } from "./order.schemas.js";
import { scheduleExpiry } from "./order.service.js";
import type { CheckoutResult, PublicOrder } from "./order.types.js";
import { confirmPayment, payOrder, paymentUrlOf } from "./payment.service.js";
import { Shipment, type ShipmentFields } from "./shipment.model.js";

export const toPublicOrder = (order: OrderFields): PublicOrder => ({
  id: order._id.toHexString(),
  number: order.number,
  status: order.status,
  total: order.totals.total,
  expiresAt: order.expiresAt.toISOString(),
  paymentStatus: order.payment.status,
});

/** Turns the cart into an order that holds its stock (PRD §4.9): paid at once
 * from the wallet, or waiting for a card, with the page to pay it on. The same * `key` again answers with the order it made the first time. */
export async function checkout(
  userId: Types.ObjectId,
  key: string,
  body: CheckoutBody,
  locale: Locale,
): Promise<CheckoutResult> {
  const made = () => Order.findOne({ userId, checkoutKey: key }).lean();
  let order: OrderFields | null = await made();
  if (order?.status === "pending_payment" && order.payment.intentId) {
    // Paid on the page already, unheard of yet: never send them to pay again.
    await confirmPayment(order.payment.intentId);
    order = await made();
  }
  if (!order) {
    try {
      order = await placeOrder(userId, key, body, locale);
    } catch (error) {
      // Its twin, sent at the same moment, was faster and took the stock.
      order = await made();
      if (!order) throw error;
    }
  }
  return {
    order: toPublicOrder(order),
    paymentUrl: await paymentUrlOf(order, locale),
  };
}

/** Unpaid orders hold their stock until they expire; more than this would let
 * one person keep a product off sale (PRD §4.9). shortcut: counted before the
 * transaction, so two checkouts at the same moment can pass it by one; move the
 * count onto the user's document if that ever matters. */
export const MAX_UNPAID_ORDERS = 3;

async function placeOrder(
  userId: Types.ObjectId,
  key: string,
  body: CheckoutBody,
  locale: Locale,
): Promise<OrderFields> {
  const unpaid = await Order.countDocuments({
    userId,
    status: "pending_payment",
  });
  if (unpaid >= MAX_UNPAID_ORDERS) {
    throw new ConflictError(
      "TOO_MANY_UNPAID",
      "Pay or cancel your unpaid orders first",
    );
  }
  const [address, cart, settings] = await Promise.all([
    Address.findOne({ _id: new Types.ObjectId(body.addressId), userId }).lean(),
    Cart.findOne({ userId }).lean(),
    readSettings(),
  ]);
  if (!address) throw new NotFoundError("Address not found");
  const items = cart?.items ?? [];
  // In English: the sellers and the panels read the same snapshot.
  const [view, offers] = await Promise.all([
    viewCart(items, [], "en"),
    offersOf(items.map((i) => i.offerId)),
  ]);
  const changed = async () =>
    new ConflictError("CART_CHANGED", "Some items changed", {
      cart: await getCart(userId, locale),
    });
  if (!areLinesSeen(view, body)) throw await changed();
  const discount = body.discountCode
    ? await discountOf(body.discountCode, userId, cartLines(view), offers)
    : undefined;
  const { shipping } = view.totals;
  const itemsSubtotal = view.totals.total - shipping;
  const total = itemsSubtotal + shipping - (discount?.amount ?? 0);
  if (total !== body.total) throw await changed();

  const now = new Date();
  const orderId = new Types.ObjectId();
  return inTransaction(async (session) => {
    const shipments: Omit<ShipmentFields, "_id" | "createdAt" | "updatedAt">[] =
      [];
    for (const {
      subtotal,
      shippingFee,
      shipsInDays,
      lines,
    } of view.shipments) {
      const snapshots: ShipmentFields["items"] = [];
      for (const { offerId, price, qty, product, variant } of lines) {
        const found = offers.get(offerId);
        // Can't be bought: it stays in the cart.
        if (!found || found.stock === 0) continue;
        const { offer } = found;
        const held =
          priceAt(now, offer) === price &&
          (await reserveStock(offer, qty, now, session));
        // Thrown, so what is already held for the others is given back.
        if (!held) throw await changed();
        snapshots.push({
          offerId: offer._id,
          productId: offer.productId,
          variantId: offer.variantId,
          title: found.product.title,
          image: product.image ?? "",
          variantLabel: variant.label,
          unitPrice: price,
          qty,
          ...held,
        });
      }
      if (snapshots.length === 0) continue;
      const { store } = offers.get(lines[0]!.offerId)!;
      // Vendora's own sales pay none (PRD §3.11).
      const commissionRate = store.isPlatform ? 0 : settings.commissionRate;
      const off = discount?.shares.get(String(store._id)) ?? 0;
      // A seller's code is paid by the seller, ours by us (PRD §4.14).
      const sellerDiscount = discount?.code.storeId ? off : 0;
      const sold = subtotal - sellerDiscount;
      const commission = Math.round(sold * commissionRate);
      shipments.push({
        orderId,
        storeId: store._id,
        items: snapshots,
        subtotal,
        sellerDiscount,
        platformDiscount: off - sellerDiscount,
        shippingFee,
        commissionRate,
        commission,
        sellerNet: sold - commission,
        arriveBy: new Date(now.getTime() + shipsInDays * 86_400_000),
        status: "awaiting_payment",
        history: [{ status: "awaiting_payment", at: now, by: "buyer", userId }],
      });
    }
    const sold = shipments.flatMap((s) => s.items.map((i) => i.productId));
    for (const id of new Set(sold.map(String))) {
      await refreshOfferStats(new Types.ObjectId(id), session);
    }

    const [created] = await Order.create(
      [
        {
          _id: orderId,
          number: await nextNumber(now, session),
          userId,
          address: {
            label: address.label,
            recipientName: address.recipientName,
            phone: address.phone,
            country: address.country,
            city: address.city,
            line1: address.line1,
            line2: address.line2,
            postalCode: address.postalCode,
          },
          ...(discount && {
            discount: {
              codeId: discount.code._id,
              code: discount.code.code,
              amount: discount.amount,
            },
          }),
          totals: {
            itemsSubtotal,
            discount: discount?.amount ?? 0,
            shipping,
            total,
          },
          payment: { method: body.paymentMethod, status: "pending" },
          status: "pending_payment",
          expiresAt: new Date(
            now.getTime() + settings.paymentTimeoutMin * 60_000,
          ),
          checkoutKey: key,
        },
      ],
      { session },
    );
    await Shipment.insertMany(shipments, { session });
    if (discount) await claimCode(discount, userId, orderId, session);
    // A code can leave nothing to pay, whatever the method.
    if (body.paymentMethod === "wallet" || total === 0) {
      return (await payOrder(orderId, session))!;
    }
    afterCommit(session, "order expiry", () => scheduleExpiry(created!));
    return created!.toObject();
  });
}

/** The lines that count and their prices are those the buyer agreed to. */
function areLinesSeen(view: PublicCart, { items }: CheckoutBody) {
  const lines = view.shipments
    .flatMap((s) => s.lines)
    .filter((l) => l.stock > 0);
  const seen = new Map(items.map((i) => [i.offerId.toLowerCase(), i]));
  return (
    lines.length === items.length &&
    lines.every((l) => {
      const item = seen.get(l.offerId);
      return item?.qty === l.qty && item.price === l.price;
    })
  );
}

/** "VD-26-000123", counted per year. Two orders at once get the same one, and
 * the unique index makes one of the transactions start over. */
async function nextNumber(now: Date, session: ClientSession) {
  const prefix = `VD-${String(now.getUTCFullYear()).slice(2)}-`;
  const last = await Order.findOne({ number: new RegExp(`^${prefix}`) })
    .sort({ number: -1 })
    .select("number")
    .session(session)
    .lean();
  const count = Number(last?.number.slice(prefix.length) ?? 0) + 1;
  return prefix + String(count).padStart(6, "0");
}

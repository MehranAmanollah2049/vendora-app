import { trusted, type ClientSession, type Types } from "mongoose";

import { getEnv } from "../../config/env.js";
import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { payments } from "../../lib/drivers/payment.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { NotFoundError } from "../../lib/errors.js";
import { localePath, type Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { scheduleAuto } from "../autoprocess/auto-schedule.js";
import { Cart } from "../cart/cart.model.js";
import { sellStock } from "../catalog/offer-stock.service.js";
import { addSales } from "../catalog/product-stats.service.js";
import { notify } from "../notifications/notification.service.js";
import { storeChannel, userChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import { postEntry, postToWallet } from "../wallet/ledger.service.js";
import { toPublicOrder } from "./checkout.service.js";
import { Order, type OrderFields } from "./order.model.js";
import type { CheckoutResult } from "./order.types.js";
import { Shipment } from "./shipment.model.js";

/** Turns an unpaid order into a paid one (PRD §4.9 step 6), once: `null` when
 * it isn't unpaid any more. A wallet pays here; a card has paid already. */
export async function payOrder(
  orderId: Types.ObjectId,
  session: ClientSession,
): Promise<OrderFields | null> {
  const now = new Date();
  const order = await Order.findOneAndUpdate(
    { _id: orderId, status: "pending_payment" },
    {
      $set: { status: "paid", "payment.status": "paid", "payment.paidAt": now },
    },
    { session, returnDocument: "after" },
  ).lean();
  if (!order) return null;
  const { userId, payment, totals } = order;
  if (payment.method === "wallet") {
    await postToWallet(session, userId, {
      amount: -totals.total,
      kind: "order_payment",
      ref: { orderId },
    });
  }

  await Shipment.updateMany(
    { orderId },
    {
      $set: { status: "paid" },
      $push: { history: { status: "paid", at: now, by: "buyer", userId } },
    },
    { session },
  );
  const shipments = await Shipment.find({ orderId }).session(session).lean();
  const vendora = await Store.findOne({ isPlatform: true })
    .select("_id")
    .session(session)
    .lean();
  // One at a time: a transaction can't run two operations at once.
  for (const s of shipments) {
    const ref = { orderId, shipmentId: s._id };
    await postEntry(session, {
      owner: s.storeId.equals(vendora?._id)
        ? "platform"
        : `store:${s.storeId.toHexString()}`,
      bucket: "pending",
      amount: s.sellerNet,
      kind: "sale_pending",
      ref,
    });
    for (const [kind, amount] of [
      ["commission", s.commission],
      ["shipping_fee", s.shippingFee],
      ["platform_discount", -s.platformDiscount],
    ] as const) {
      const bucket = "available";
      await postEntry(session, {
        owner: "platform",
        bucket,
        amount,
        kind,
        ref,
      });
    }
    for (const item of s.items) {
      await sellStock(item, session);
      await addSales(item.productId, item.qty, session);
    }
  }
  const bought = shipments.flatMap((s) => s.items.map((i) => i.offerId));
  await Cart.updateOne(
    { userId },
    {
      $pull: { items: { offerId: { $in: bought } } },
      $inc: { version: 1 },
    },
    { session },
  );
  const owners = await Store.find({
    _id: trusted({ $in: shipments.map((s) => s.storeId) }),
    ownerId: trusted({ $ne: null }),
  })
    .select("ownerId")
    .session(session)
    .lean();
  const params = { number: order.number };
  const link = orderLink(orderId);
  for (const s of shipments) {
    afterCommit(session, "auto-process", () =>
      scheduleAuto("shipment", s._id, "paid"),
    );
  }
  afterCommit(session, "order event", async () => {
    await realtime().publish(userChannel(userId), "order.updated", {
      id: orderId.toHexString(),
      status: "paid",
    });
    await notify(userId, {
      category: "orders",
      type: "order.paid",
      params,
      link,
    });
    await Promise.all(
      shipments.map(async (s) => {
        const id = s._id.toHexString();
        await realtime().publish(storeChannel(s.storeId), "shipment.created", {
          id,
        });
        const owner = owners.find((o) => o._id.equals(s.storeId));
        if (!owner) return;
        await notify(owner.ownerId!, {
          category: "seller",
          type: "shipment.created",
          params,
          link: `/seller/shipments/${id}`,
        });
      }),
    );
  });
  return order;
}

/** The buyer's order page. */
const orderLink = (id: Types.ObjectId) => `/account/orders/${id.toHexString()}`;

/** Where a card order is paid: made the first time it is asked for, so a
 * provider that was down can be tried again on the same order. */
export async function paymentUrlOf(
  { _id, status, totals, payment }: OrderFields,
  locale: Locale,
): Promise<string | undefined> {
  if (status !== "pending_payment") return undefined;
  // Its page took an answer already: a second payment could charge twice.
  if (payment.status === "processing") return undefined;
  if (payment.url) return payment.url;
  const returnUrl = new URL(
    localePath(locale, "/checkout/result"),
    getEnv().APP_URL,
  );
  returnUrl.searchParams.set("order", _id.toHexString());
  const { id, url } = await payments().createIntent({
    amount: totals.total,
    orderId: _id.toHexString(),
    returnUrl: returnUrl.href,
  });
  const { matchedCount } = await Order.updateOne(
    { _id, "payment.intentId": null },
    { $set: { "payment.intentId": id, "payment.url": url } },
  );
  if (matchedCount === 1) return url;
  // The same checkout, sent twice at once: only one of the pages is used.
  return (await Order.findById(_id).lean())?.payment.url;
}

/** Asks the provider whether a card payment went through, and applies it.
 * Webhooks and the return page both come here, in any order and any number of
 * times. `declined`: the gateway said the card failed (its status alone
 * can't tell a decline from a page nobody used yet). */
export async function confirmPayment(
  intentId: string,
  declined = false,
): Promise<void> {
  const order = await Order.findOne({ "payment.intentId": intentId }).lean();
  if (!order || order.payment.status === "paid") return;
  const intent = await payments().retrieveIntent(intentId);
  const noted =
    intent?.status === "pending"
      ? "processing"
      : intent?.status === "requires_payment" && declined
        ? "failed"
        : null;
  if (noted) {
    // Only words for the buyer: money that comes later is applied the same.
    await Order.updateOne(
      {
        _id: order._id,
        "payment.intentId": intentId,
        "payment.status": trusted({ $in: ["pending", "processing", "failed"] }),
      },
      { $set: { "payment.status": noted } },
    );
  }
  if (intent?.status !== "succeeded") return;
  if (intent.amount !== order.totals.total) {
    logger.error({ orderId: order._id, intentId }, "paid amount is wrong");
    return;
  }
  await inTransaction(async (session) => {
    if (await payOrder(order._id, session)) return;
    // Too late, the order has ended: the money goes to their wallet.
    const late = await Order.findOneAndUpdate(
      {
        _id: order._id,
        status: trusted({ $in: ["expired", "cancelled"] }),
        "payment.status": trusted({ $ne: "paid" }),
      },
      { $set: { "payment.status": "paid", "payment.paidAt": new Date() } },
      { session },
    ).lean();
    if (!late) return;
    await postToWallet(session, late.userId, {
      amount: intent.amount,
      kind: "order_refund",
      ref: { orderId: late._id, paymentIntentId: intentId },
    });
    afterCommit(session, "late payment notice", () =>
      notify(late.userId, {
        category: "payments",
        type: "order.refunded",
        params: { number: late.number },
        link: orderLink(late._id),
      }),
    );
  });
}

/** The buyer is back from the payment page, maybe before the webhook. */
export async function verifyPayment(
  userId: Types.ObjectId,
  orderId: string,
): Promise<OrderFields> {
  const find = () => Order.findOne({ _id: orderId, userId }).lean();
  const order = await find();
  if (!order) throw new NotFoundError("Order not found");
  if (!order.payment.intentId) return order;
  await confirmPayment(order.payment.intentId);
  return (await find())!;
}

/** "Pay $X" on an unpaid order (PRD §4.9 step 8): the page to pay it on. One
 * paid meanwhile is applied instead; a payment the provider gave up on is
 * replaced by a new one. A declined card keeps its payment, which can be
 * tried again. An order that is over has no page. */
export async function retryPayment(
  userId: Types.ObjectId,
  orderId: string,
  locale: Locale,
): Promise<CheckoutResult> {
  const find = () => Order.findOne({ _id: orderId, userId }).lean();
  let order = await find();
  if (!order) throw new NotFoundError("Order not found");
  const { intentId } = order.payment;
  if (order.status === "pending_payment" && intentId) {
    const intent = await payments().retrieveIntent(intentId);
    // A payment the gateway still decides on is noted; it keeps its page.
    if (intent?.status === "succeeded" || intent?.status === "pending") {
      await confirmPayment(intentId);
    }
    if (!intent || intent.status === "canceled") {
      // It can never be paid, so nothing is lost by forgetting it.
      await Order.updateOne(
        {
          _id: order._id,
          status: "pending_payment",
          "payment.intentId": intentId,
        },
        {
          $unset: { "payment.intentId": 1, "payment.url": 1 },
          $set: { "payment.status": "pending" },
        },
      );
    }
    order = (await find())!;
  }
  return {
    order: toPublicOrder(order),
    paymentUrl: await paymentUrlOf(order, locale),
  };
}

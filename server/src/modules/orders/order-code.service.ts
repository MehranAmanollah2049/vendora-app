// A discount code on an order that waits for payment (PRD §4.9 step 8,
// §4.14): the buyer puts one on, swaps it or takes it off before paying.
import { trusted, type Types } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { payments } from "../../lib/drivers/payment.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { offersOf } from "../cart/cart-view.service.js";
import {
  claimCode,
  discountOf,
  releaseCode,
} from "../discounts/discount.service.js";
import { Order, type OrderFields } from "./order.model.js";
import { confirmPayment, payOrder } from "./payment.service.js";
import { Shipment } from "./shipment.model.js";

const paying = () =>
  new ConflictError("PAYMENT_STARTED", "It is being paid already");

/**
 * Puts `text` on the order in place of its code, or takes the code off with
 * `null`. The code is checked against what the order holds at the prices it
 * holds them; the shipments' shares, the total and the code's use change at
 * once, and the old payment page is dropped, so the next "Pay" asks for the
 * new total. A code that leaves nothing to pay pays the order.
 */
export async function setOrderCode(
  userId: Types.ObjectId,
  orderId: string,
  text: string | null,
): Promise<void> {
  const order = await Order.findOne({ _id: orderId, userId }).lean();
  if (!order) throw new NotFoundError("Order not found");
  if ((order.discount?.code ?? null) === text) return;
  if (order.status !== "pending_payment") {
    throw new ConflictError("INVALID_TRANSITION", "The order isn't waiting");
  }
  await assertNotPaying(order);

  const shipments = await Shipment.find({ orderId: order._id }).lean();
  const items = shipments.flatMap((s) => s.items);
  const discount = text
    ? await discountOf(
        text,
        userId,
        items.map((i) => ({
          offerId: i.offerId.toHexString(),
          price: i.unitPrice,
          qty: i.qty,
        })),
        await offersOf(items.map((i) => i.offerId)),
      )
    : undefined;
  const amount = discount?.amount ?? 0;
  const total = order.totals.itemsSubtotal + order.totals.shipping - amount;

  await inTransaction(async (session) => {
    // Still waiting, on the same page: a payment that started meanwhile wins.
    const { matchedCount } = await Order.updateOne(
      {
        _id: order._id,
        status: "pending_payment",
        "payment.status": trusted({ $ne: "processing" }),
        "payment.intentId": order.payment.intentId ?? null,
      },
      {
        $set: {
          "totals.discount": amount,
          "totals.total": total,
          "payment.status": "pending",
          ...(discount && {
            discount: {
              codeId: discount.code._id,
              code: discount.code.code,
              amount,
            },
          }),
        },
        // shortcut: the old page can't be closed at the gateway (no cancel in
        // the driver); a payment made on it right now finds no order and is
        // only logged. Add a cancel call if the gateway gets one.
        $unset: {
          "payment.intentId": 1,
          "payment.url": 1,
          ...(!discount && { discount: 1 }),
        },
      },
      { session },
    );
    if (matchedCount === 0) throw paying();
    await releaseCode(order._id, session);
    for (const s of shipments) {
      const off = discount?.shares.get(String(s.storeId)) ?? 0;
      // A seller's code is paid by the seller, ours by us (PRD §4.14).
      const sellerDiscount = discount?.code.storeId ? off : 0;
      const sold = s.subtotal - sellerDiscount;
      const commission = Math.round(sold * s.commissionRate);
      await Shipment.updateOne(
        { _id: s._id },
        {
          $set: {
            sellerDiscount,
            platformDiscount: off - sellerDiscount,
            commission,
            sellerNet: sold - commission,
          },
        },
        { session },
      );
    }
    if (discount) await claimCode(discount, userId, order._id, session);
    if (total === 0) await payOrder(order._id, session);
  });
}

/** A page that took a payment, or is taking one, keeps the order as it is. */
async function assertNotPaying({ payment }: OrderFields): Promise<void> {
  if (payment.status === "processing") throw paying();
  if (!payment.intentId) return;
  const intent = await payments().retrieveIntent(payment.intentId);
  if (intent?.status === "succeeded" || intent?.status === "pending") {
    await confirmPayment(payment.intentId);
    throw paying();
  }
}

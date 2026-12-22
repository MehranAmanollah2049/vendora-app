import type { Types } from "mongoose";

import { inTransaction } from "../../lib/after-commit.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { releaseStock } from "../catalog/offer-stock.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { releaseCode } from "../discounts/discount.service.js";
import { Order, type OrderFields } from "./order.model.js";
import { Shipment } from "./shipment.model.js";

/** An unpaid order ends, by its deadline or its buyer, and gives back the
 * stock and the discount code it held (PRD §4.9). Nothing happens to one that isn't unpaid any
 * more, so it can run twice or race a payment. */
export function closeUnpaidOrder(
  orderId: Types.ObjectId | string,
  status: "expired" | "cancelled",
): Promise<boolean> {
  return inTransaction(async (session) => {
    const order = await Order.findOneAndUpdate(
      { _id: orderId, status: "pending_payment" },
      { $set: { status, "payment.status": "expired" } },
      { session },
    ).lean();
    if (!order) return false;
    await releaseCode(order._id, session);
    const shipments = await Shipment.find({ orderId: order._id })
      .session(session)
      .lean();
    await Shipment.updateMany(
      { orderId: order._id },
      {
        $set: { status: "cancelled" },
        $push: {
          history: {
            status: "cancelled",
            at: new Date(),
            by: status === "expired" ? "auto" : "buyer",
          },
        },
      },
      { session },
    );
    // One at a time: a transaction can't run two operations at once.
    const items = shipments.flatMap((s) => s.items);
    for (const item of items) await releaseStock(item, session);
    for (const id of new Set(items.map((i) => i.productId.toHexString()))) {
      const { productId } = items.find((i) => i.productId.equals(id))!;
      await refreshOfferStats(productId, session);
    }
    return true;
  });
}

onJob("expire-order", async ({ orderId }) => {
  await closeUnpaidOrder(String(orderId), "expired");
});

export const scheduleExpiry = ({
  _id,
  expiresAt,
}: Pick<OrderFields, "_id" | "expiresAt">): Promise<void> =>
  jobs().publish(
    "expire-order",
    { orderId: _id.toHexString() },
    Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 1000)),
  );

/** The local job timers end with the process: a new one starts them again. */
export async function resumeExpiries(): Promise<void> {
  const unpaid = await Order.find({ status: "pending_payment" })
    .select("expiresAt")
    .lean();
  await Promise.all(unpaid.map(scheduleExpiry));
}

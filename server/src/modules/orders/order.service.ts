import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { releaseStock } from "../catalog/offer-stock.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { releaseCode } from "../discounts/discount.service.js";
import { notify } from "../notifications/notification.service.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import { toPublicOrder } from "./checkout.service.js";
import { Order, type OrderFields } from "./order.model.js";
import type { ActiveOrder, OrderDetail } from "./order.types.js";
import { paymentUrlOf } from "./payment.service.js";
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
    const { userId, number } = order;
    afterCommit(session, "order event", async () => {
      await realtime().publish(userChannel(userId), "order.updated", {
        id: order._id.toHexString(),
        status,
      });
      // The buyer who cancelled knows already.
      if (status === "expired") {
        await notify(userId, {
          category: "orders",
          type: "order.expired",
          params: { number },
          link: "/cart",
        });
      }
    });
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

/** One of the buyer's orders, for its result page (PRD §12.5). */
export async function getOrder(
  userId: Types.ObjectId,
  orderId: string,
  locale: Locale,
): Promise<OrderDetail> {
  const order = await Order.findOne({ _id: orderId, userId }).lean();
  if (!order) throw new NotFoundError("Order not found");
  const shipments = await Shipment.find({ orderId: order._id })
    .sort({ _id: 1 })
    .lean();
  const stores = await Store.find({
    _id: trusted({ $in: shipments.map((s) => s.storeId) }),
  })
    .select("name isPlatform")
    .lean();
  const { payment, address, createdAt } = order;
  return {
    ...toPublicOrder(order),
    paymentMethod: payment.method,
    paidAt: payment.paidAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
    address,
    shipments: shipments.map((s) => {
      const store = stores.find((x) => x._id.equals(s.storeId));
      return {
        id: s._id.toHexString(),
        store: {
          name: store?.name ?? "",
          isPlatform: store?.isPlatform ?? false,
        },
        arriveBy: s.arriveBy.toISOString(),
        items: s.items.map((i) => ({
          title: localize(i.title, locale),
          image: i.image,
          qty: i.qty,
        })),
      };
    }),
    paymentUrl: await paymentUrlOf(order, locale),
  };
}

const ACTIVE_SHOWN = 5;

/** The buyer's newest paid orders with where each shipment is, for the
 * dashboard (PRD §12.6). The tiles count them all. */
export async function listActiveOrders(
  userId: Types.ObjectId,
  locale: Locale,
): Promise<ActiveOrder[]> {
  const orders = await Order.find({ userId, status: "paid" })
    .sort({ createdAt: -1 })
    .limit(ACTIVE_SHOWN)
    .select("number createdAt")
    .lean();
  const shipments = await Shipment.find({
    orderId: trusted({ $in: orders.map((o) => o._id) }),
  })
    .sort({ _id: 1 })
    .select("orderId storeId status history items tracking")
    .lean();
  const stores = await Store.find({
    _id: trusted({ $in: shipments.map((s) => s.storeId) }),
  })
    .select("name")
    .lean();
  return orders.map((o) => ({
    id: o._id.toHexString(),
    number: o.number,
    createdAt: o.createdAt.toISOString(),
    shipments: shipments
      .filter((s) => s.orderId.equals(o._id))
      .map((s) => ({
        id: s._id.toHexString(),
        store: {
          name: stores.find((x) => x._id.equals(s.storeId))?.name ?? "",
        },
        // A paid order's shipments are past `awaiting_payment`.
        status: s.status as ActiveOrder["shipments"][number]["status"],
        since: (s.history.at(-1)?.at ?? o.createdAt).toISOString(),
        item: {
          title: localize(s.items[0]!.title, locale),
          image: s.items[0]!.image,
        },
        itemCount: s.items.length,
        trackingNumber:
          s.status === "sending" ? (s.tracking?.number ?? null) : null,
      })),
  }));
}

/** The buyer gives up on an order that waits for payment (PRD §4.9 step 8). */
export async function cancelOrder(
  userId: Types.ObjectId,
  orderId: string,
): Promise<OrderFields> {
  const find = () => Order.findOne({ _id: orderId, userId }).lean();
  if (!(await find())) throw new NotFoundError("Order not found");
  // Already paid or over: nothing changes, and the order says what it is.
  await closeUnpaidOrder(orderId, "cancelled");
  return (await find())!;
}

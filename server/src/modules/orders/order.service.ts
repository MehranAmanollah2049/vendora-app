import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { jobs, onJob } from "../../lib/drivers/jobs.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { releaseStock, restock } from "../catalog/offer-stock.service.js";
import {
  addSales,
  refreshOfferStats,
} from "../catalog/product-stats.service.js";
import { LedgerEntry } from "../wallet/ledger-entry.model.js";
import { postEntry, postToWallet } from "../wallet/ledger.service.js";
import { releaseCode } from "../discounts/discount.service.js";
import { notify } from "../notifications/notification.service.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Product } from "../catalog/product.model.js";
import { Store } from "../stores/store.model.js";
import { toPublicOrder } from "./checkout.service.js";
import { Order, type OrderFields } from "./order.model.js";
import type { CancelReason, MyOrdersQuery, OrderTab } from "./order.schemas.js";
import type {
  ActiveOrder,
  OrderCard,
  OrderCounts,
  OrderDetail,
} from "./order.types.js";
import { paymentUrlOf } from "./payment.service.js";
import { Shipment, type ShipmentFields } from "./shipment.model.js";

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

/** One of the buyer's orders, for its result page and its order page
 * (PRD §12.5, §12.6). */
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
  const [stores, products, refunds] = await Promise.all([
    Store.find({ _id: trusted({ $in: shipments.map((s) => s.storeId) }) })
      .select("name isPlatform")
      .lean(),
    Product.find({
      _id: trusted({
        $in: shipments.flatMap((s) => s.items.map((i) => i.productId)),
      }),
    })
      .select("slug")
      .lean(),
    LedgerEntry.find({ "ref.orderId": order._id, kind: "order_refund" })
      .select("amount")
      .lean(),
  ]);
  const { payment, address, createdAt, totals } = order;
  const sent = new Set(["sending", "delivered"]);
  return {
    ...toPublicOrder(order),
    paymentMethod: payment.method,
    paidAt: payment.paidAt?.toISOString() ?? null,
    createdAt: createdAt.toISOString(),
    address,
    totals,
    refunded: refunds.reduce((sum, e) => sum + e.amount, 0),
    shipments: shipments.map((s) => {
      const store = stores.find((x) => x._id.equals(s.storeId));
      return {
        id: s._id.toHexString(),
        store: {
          name: store?.name ?? "",
          isPlatform: store?.isPlatform ?? false,
        },
        arriveBy: s.arriveBy.toISOString(),
        status: s.status,
        history: s.history.map(({ status, at, by }) => ({
          status,
          at: at.toISOString(),
          by,
        })),
        tracking:
          s.tracking && sent.has(s.status)
            ? { number: s.tracking.number, carrier: s.tracking.carrier }
            : null,
        shippingFee: s.shippingFee,
        paid: paidFor(s),
        items: s.items.map((i) => ({
          title: localize(i.title, locale),
          image: i.image,
          qty: i.qty,
          variantLabel: i.variantLabel,
          unitPrice: i.unitPrice,
          product: {
            id: i.productId.toHexString(),
            slug: products.find((p) => p._id.equals(i.productId))?.slug ?? "",
          },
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

/** What the buyer paid for one shipment, and gets back if it is cancelled. */
export const paidFor = (
  s: Pick<
    ShipmentFields,
    "subtotal" | "sellerDiscount" | "platformDiscount" | "shippingFee"
  >,
) => s.subtotal - s.sellerDiscount - s.platformDiscount + s.shippingFee;

/** The buyer stops a paid shipment before it is sent (PRD §4.12): the money
 * goes back to their wallet, the stock back on sale, and every entry of its
 * sale is reversed, all at once. The last one left cancels its order. */
export async function cancelShipment(
  userId: Types.ObjectId,
  shipmentId: string,
  reason: CancelReason,
): Promise<string> {
  const found = await Shipment.findById(shipmentId).select("orderId").lean();
  if (!found || !(await Order.exists({ _id: found.orderId, userId }))) {
    throw new NotFoundError("Shipment not found");
  }
  return inTransaction(async (session) => {
    const s = await Shipment.findOneAndUpdate(
      { _id: shipmentId, status: trusted({ $in: ["paid", "checking"] }) },
      {
        $set: { status: "cancelled" },
        $unset: { autoAt: 1 },
        $push: {
          history: {
            status: "cancelled",
            at: new Date(),
            by: "buyer",
            userId,
            note: reason,
          },
        },
      },
      { session },
    ).lean();
    if (!s) {
      throw new ConflictError(
        "SHIPMENT_NOT_CANCELLABLE",
        "It is on its way and can no longer be cancelled",
      );
    }
    const { orderId } = s;
    const ref = { orderId, shipmentId: s._id };
    await postToWallet(session, userId, {
      amount: paidFor(s),
      kind: "order_refund",
      ref,
    });
    const store = await Store.findById(s.storeId)
      .select("isPlatform")
      .session(session)
      .lean();
    await postEntry(session, {
      owner: store?.isPlatform
        ? "platform"
        : `store:${s.storeId.toHexString()}`,
      bucket: "pending",
      amount: -s.sellerNet,
      kind: "sale_reversed",
      ref,
    });
    // One at a time: a transaction can't run two operations at once.
    for (const [kind, amount] of [
      ["commission", -s.commission],
      ["shipping_fee", -s.shippingFee],
      ["platform_discount", s.platformDiscount],
    ] as const) {
      await postEntry(session, {
        owner: "platform",
        bucket: "available",
        amount,
        kind,
        ref,
      });
    }
    for (const item of s.items) {
      await restock(item, session);
      await addSales(item.productId, -item.qty, session);
    }
    for (const id of new Set(s.items.map((i) => i.productId.toHexString()))) {
      const { productId } = s.items.find((i) => i.productId.equals(id))!;
      await refreshOfferStats(productId, session);
    }
    const left = await Shipment.exists({
      orderId,
      status: trusted({ $ne: "cancelled" }),
    }).session(session);
    if (!left) {
      await Order.updateOne(
        { _id: orderId },
        { $set: { status: "cancelled" } },
        { session },
      );
      await releaseCode(orderId, session);
    }
    const status = left ? "paid" : "cancelled";
    afterCommit(session, "order event", () =>
      realtime().publish(userChannel(userId), "order.updated", {
        id: orderId.toHexString(),
        status,
      }),
    );
    return orderId.toHexString();
  });
}

/** The order statuses each tab of the Orders page shows (PRD §12.6), as the
 * account home's tiles count them. */
const TAB_STATUSES: Record<OrderTab, OrderFields["status"][]> = {
  active: ["paid"],
  unpaid: ["pending_payment"],
  delivered: ["completed"],
  cancelled: ["cancelled", "expired"],
};
export const ORDERS_PER_PAGE = 20;
const THUMBS = 4;

/** One page of the buyer's orders in a tab, newest first, optionally only
 * those whose number holds `q`, with every tab's count (PRD §12.6). */
export async function listMyOrders(
  userId: Types.ObjectId,
  { tab, q, page }: MyOrdersQuery,
  locale: Locale,
): Promise<{ data: OrderCard[]; total: number; counts: OrderCounts }> {
  const filter = {
    userId,
    status: trusted({ $in: TAB_STATUSES[tab] }),
    // `q` holds only letters, digits and dashes.
    ...(q && { number: new RegExp(q, "i") }),
  };
  const [orders, total, groups] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * ORDERS_PER_PAGE)
      .limit(ORDERS_PER_PAGE)
      .lean(),
    Order.countDocuments(filter),
    Order.aggregate<{ _id: OrderFields["status"]; n: number }>([
      { $match: { userId } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
  ]);
  const counts = { active: 0, unpaid: 0, delivered: 0, cancelled: 0 };
  for (const { _id, n } of groups) {
    const t = (Object.keys(TAB_STATUSES) as OrderTab[]).find((k) =>
      TAB_STATUSES[k].includes(_id),
    );
    if (t) counts[t] += n;
  }

  const shipments = await Shipment.find({
    orderId: trusted({ $in: orders.map((o) => o._id) }),
  })
    .sort({ _id: 1 })
    .select("orderId storeId status history items")
    .lean();
  const [stores, products] = await Promise.all([
    Store.find({ _id: trusted({ $in: shipments.map((s) => s.storeId) }) })
      .select("name")
      .lean(),
    Product.find({
      _id: trusted({
        $in: shipments.flatMap((s) => s.items.map((i) => i.productId)),
      }),
    })
      .select("slug")
      .lean(),
  ]);
  const data = orders.map((o) => {
    const own = shipments.filter((s) => s.orderId.equals(o._id));
    return {
      ...toPublicOrder(o),
      createdAt: o.createdAt.toISOString(),
      paymentMethod: o.payment.method,
      paidAt: o.payment.paidAt?.toISOString() ?? null,
      shipments: own.map((s) => ({
        id: s._id.toHexString(),
        store: {
          name: stores.find((x) => x._id.equals(s.storeId))?.name ?? "",
        },
        status: s.status,
        since: (s.history.at(-1)?.at ?? o.createdAt).toISOString(),
      })),
      items: own
        .flatMap((s) => s.items)
        .slice(0, THUMBS)
        .map((i) => ({
          title: localize(i.title, locale),
          image: i.image,
          qty: i.qty,
          product: {
            id: i.productId.toHexString(),
            slug: products.find((p) => p._id.equals(i.productId))?.slug ?? "",
          },
        })),
    };
  });
  return { data, total, counts };
}

import { trusted, type Types } from "mongoose";

import type { Locale } from "../../lib/locale.js";
import { Order, type OrderFields } from "../orders/order.model.js";
import { getOrder } from "../orders/order.service.js";
import { Shipment } from "../orders/shipment.model.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type {
  AdminOrdersQuery,
  AdminShipmentsQuery,
  ORDER_PAYMENTS,
} from "./admin.schemas.js";
import type {
  AdminOrder,
  AdminOrderRow,
  AdminShipmentRow,
  OrderCounts,
} from "./admin.types.js";

export const ADMIN_ORDERS_PER_PAGE = 20;
const escape = (q: string) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Orders whose number or buyer's name holds `q` (none: every order). */
async function orderFilter(q: string | undefined) {
  if (!q) return {};
  const re = new RegExp(escape(q), "i");
  const buyers = await User.find({ name: re }).select("_id").lean();
  return {
    $or: [
      { number: re },
      { userId: trusted({ $in: buyers.map((u) => u._id) }) },
    ],
  };
}

const counts = async (): Promise<OrderCounts> => {
  const [orders, shipments] = await Promise.all([
    Order.estimatedDocumentCount(),
    Shipment.estimatedDocumentCount(),
  ]);
  return { orders, shipments };
};

async function buyersOf(userIds: Types.ObjectId[]) {
  const users = await User.find({ _id: trusted({ $in: userIds }) })
    .select("name avatarUrl")
    .lean();
  return (id: Types.ObjectId) => users.find((u) => u._id.equals(id));
}

/** The order statuses behind each payment pill: a cancelled order was paid
 * and refunded. */
const PAYMENT_STATUSES: Record<
  (typeof ORDER_PAYMENTS)[number],
  OrderFields["status"][]
> = {
  paid: ["paid", "completed"],
  pending: ["pending_payment"],
  expired: ["expired"],
  refunded: ["cancelled"],
};

/** One page of every order, newest first (PRD §12.8). */
export async function listAdminOrders({
  q,
  status,
  buyer: buyerId,
  page,
}: AdminOrdersQuery) {
  const filter = {
    ...(await orderFilter(q)),
    ...(buyerId && { userId: buyerId }),
    ...(status && { status: trusted({ $in: PAYMENT_STATUSES[status] }) }),
  };
  const [orders, total, all] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * ADMIN_ORDERS_PER_PAGE)
      .limit(ADMIN_ORDERS_PER_PAGE)
      .lean(),
    Order.countDocuments(filter),
    counts(),
  ]);
  const shipments = await Shipment.find({
    orderId: trusted({ $in: orders.map((o) => o._id) }),
  })
    .select("orderId storeId")
    .sort({ _id: 1 })
    .lean();
  const [stores, buyer] = await Promise.all([
    Store.find({ _id: trusted({ $in: shipments.map((s) => s.storeId) }) })
      .select("name logo")
      .lean(),
    buyersOf(orders.map((o) => o.userId)),
  ]);
  const data: AdminOrderRow[] = orders.map((o) => {
    const user = buyer(o.userId);
    return {
      id: o._id.toHexString(),
      number: o.number,
      createdAt: o.createdAt.toISOString(),
      status: o.status,
      paymentMethod: o.payment.method,
      buyer: {
        name: user?.name ?? o.address.recipientName,
        avatarUrl: user?.avatarUrl ?? null,
        city: o.address.city,
      },
      stores: shipments
        .filter((s) => s.orderId.equals(o._id))
        .map((s) => {
          const store = stores.find((x) => x._id.equals(s.storeId));
          return { name: store?.name ?? "", logo: store?.logo ?? null };
        }),
      total: o.totals.total,
    };
  });
  return { data, total, counts: all };
}

/** One page of every shipment, newest first, optionally of one store. */
export async function listAdminShipments({
  q,
  store,
  status,
  page,
}: AdminShipmentsQuery) {
  const matching = q
    ? await Order.find(await orderFilter(q))
        .select("_id")
        .lean()
    : null;
  const filter = {
    ...(store && { storeId: store }),
    ...(status && { status }),
    ...(matching && { orderId: trusted({ $in: matching.map((o) => o._id) }) }),
  };
  const [shipments, total, all, everyStore] = await Promise.all([
    Shipment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * ADMIN_ORDERS_PER_PAGE)
      .limit(ADMIN_ORDERS_PER_PAGE)
      .lean(),
    Shipment.countDocuments(filter),
    counts(),
    // shortcut: every store in one list, fine for a demo; a store search once there are hundreds.
    Store.find()
      .select("name logo isPlatform ownerId")
      .sort({ name: 1 })
      .lean(),
  ]);
  const orders = await Order.find({
    _id: trusted({ $in: shipments.map((s) => s.orderId) }),
  })
    .select("number userId address.recipientName address.city")
    .lean();
  const people = await buyersOf([
    ...orders.map((o) => o.userId),
    ...everyStore.flatMap((s) => (s.ownerId ? [s.ownerId] : [])),
  ]);
  const data: AdminShipmentRow[] = shipments.map((s) => {
    const order = orders.find((o) => o._id.equals(s.orderId));
    const user = order && people(order.userId);
    const shop = everyStore.find((x) => x._id.equals(s.storeId));
    return {
      id: s._id.toHexString(),
      orderId: s.orderId.toHexString(),
      orderNumber: order?.number ?? "",
      createdAt: s.createdAt.toISOString(),
      status: s.status,
      autoAt: s.autoAt?.toISOString() ?? null,
      store: {
        id: s.storeId.toHexString(),
        name: shop?.name ?? "",
        logo: shop?.logo ?? null,
        isPlatform: shop?.isPlatform ?? false,
        owner: (shop?.ownerId && people(shop.ownerId)?.name) || null,
      },
      buyer: {
        name: user?.name ?? order?.address.recipientName ?? "",
        avatarUrl: user?.avatarUrl ?? null,
        city: order?.address.city ?? "",
      },
      subtotal: s.subtotal,
    };
  });
  return {
    data,
    total,
    counts: all,
    stores: everyStore.map((s) => ({ id: s._id.toHexString(), name: s.name })),
  };
}

/** Any order, read-only, with what Vendora earns from it (PRD §12.8). */
export async function getAdminOrder(
  orderId: string,
  locale: Locale,
): Promise<AdminOrder> {
  const { paymentUrl: _, ...order } = await getOrder(null, orderId, locale);
  const [owner, shipments] = await Promise.all([
    Order.findById(orderId).select("userId").lean(),
    Shipment.find({ orderId }).select("commission").lean(),
  ]);
  const user = await User.findById(owner!.userId)
    .select("name avatarUrl")
    .lean();
  const commission = (id: string) =>
    shipments.find((s) => s._id.toHexString() === id)?.commission ?? 0;
  return {
    ...order,
    buyer: {
      name: user?.name ?? order.address.recipientName,
      avatarUrl: user?.avatarUrl ?? null,
    },
    commission: shipments.reduce((sum, s) => sum + s.commission, 0),
    shipments: order.shipments.map((s) => ({
      ...s,
      commission: commission(s.id),
    })),
  };
}

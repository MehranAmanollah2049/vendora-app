import { trusted, type Types } from "mongoose";

import { NotFoundError } from "../../lib/errors.js";
import { localize, type Locale } from "../../lib/locale.js";
import { Order } from "../orders/order.model.js";
import { paidFor } from "../orders/order.service.js";
import { Shipment, type ShipmentFields } from "../orders/shipment.model.js";
import type { ShipmentsQuery, ShipmentTab } from "./seller.schemas.js";
import type {
  SellerShipment,
  SellerShipmentRow,
  ShipmentCounts,
} from "./seller.types.js";

const TAB_STATUSES: Record<ShipmentTab, ShipmentFields["status"][]> = {
  active: ["paid", "checking", "sending"],
  delivered: ["delivered"],
  cancelled: ["cancelled"],
};
export const SHIPMENTS_PER_PAGE = 20;
const THUMBS = 3;

const paidAt = (s: Pick<ShipmentFields, "history" | "createdAt">) =>
  (s.history.find((h) => h.status === "paid")?.at ?? s.createdAt).toISOString();

/** One page of the store's shipments in a tab, newest first, optionally only
 * those whose order number holds `q`, with every tab's count (PRD §12.7). */
export async function listShipments(
  storeId: Types.ObjectId,
  { tab, q, page }: ShipmentsQuery,
  locale: Locale,
): Promise<{
  data: SellerShipmentRow[];
  total: number;
  counts: ShipmentCounts;
}> {
  // `q` holds only letters, digits and dashes.
  const matching = q
    ? await Order.find({
        number: new RegExp(q, "i"),
        status: trusted({ $ne: "pending_payment" }),
      })
        .select("_id")
        .lean()
    : null;
  const filter = {
    storeId,
    // Never paid (the order ran out of time): nothing the store ever sold.
    "history.status": "paid" as const,
    status: trusted({ $in: TAB_STATUSES[tab] }),
    ...(matching && { orderId: trusted({ $in: matching.map((o) => o._id) }) }),
  };
  const [shipments, total, groups] = await Promise.all([
    Shipment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * SHIPMENTS_PER_PAGE)
      .limit(SHIPMENTS_PER_PAGE)
      .lean(),
    Shipment.countDocuments(filter),
    Shipment.aggregate<{ _id: ShipmentFields["status"]; n: number }>([
      { $match: { storeId, "history.status": "paid" } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
  ]);
  const counts = { active: 0, delivered: 0, cancelled: 0 };
  for (const { _id, n } of groups) {
    const t = (Object.keys(TAB_STATUSES) as ShipmentTab[]).find((k) =>
      TAB_STATUSES[k].includes(_id),
    );
    if (t) counts[t] += n;
  }
  const orders = await Order.find({
    _id: trusted({ $in: shipments.map((s) => s.orderId) }),
  })
    .select("number address.recipientName address.city")
    .lean();
  const data = shipments.map((s) => {
    const order = orders.find((o) => o._id.equals(s.orderId));
    return {
      id: s._id.toHexString(),
      orderNumber: order?.number ?? "",
      paidAt: paidAt(s),
      buyer: {
        name: order?.address.recipientName ?? "",
        city: order?.address.city ?? "",
      },
      status: s.status,
      subtotal: s.subtotal,
      sellerNet: s.sellerNet,
      items: s.items.slice(0, THUMBS).map((i) => ({
        title: localize(i.title, locale),
        image: i.image,
        qty: i.qty,
      })),
    };
  });
  return { data, total, counts };
}

/** One of the store's shipments, for its page (PRD §12.7). */
export async function getShipment(
  storeId: Types.ObjectId,
  shipmentId: string,
  locale: Locale,
): Promise<SellerShipment> {
  const s = await Shipment.findOne({
    _id: shipmentId,
    storeId,
    "history.status": "paid",
  }).lean();
  if (!s) throw new NotFoundError("Shipment not found");
  const order = (await Order.findById(s.orderId)
    .select("number address discount")
    .lean())!;
  return {
    id: s._id.toHexString(),
    orderNumber: order.number,
    paidAt: paidAt(s),
    buyer: { name: order.address.recipientName, city: order.address.city },
    status: s.status,
    history: s.history
      .filter((h) => h.status !== "awaiting_payment")
      .map(({ status, at, by }) => ({ status, at: at.toISOString(), by })),
    tracking: s.tracking
      ? { number: s.tracking.number, carrier: s.tracking.carrier }
      : null,
    items: s.items.map((i) => ({
      title: localize(i.title, locale),
      image: i.image,
      variantLabel: i.variantLabel,
      qty: i.qty,
      unitPrice: i.unitPrice,
    })),
    subtotal: s.subtotal,
    sellerDiscount: s.sellerDiscount,
    // The order's one code is the store's when the store paid for it.
    code: s.sellerDiscount > 0 ? (order.discount?.code ?? null) : null,
    refund: paidFor(s),
    commissionRate: s.commissionRate,
    commission: s.commission,
    sellerNet: s.sellerNet,
  };
}

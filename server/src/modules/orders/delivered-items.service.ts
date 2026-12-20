import { trusted, type Types } from "mongoose";

import { Order } from "./order.model.js";
import { Shipment, type ShipmentFields } from "./shipment.model.js";

export type DeliveredItem = ShipmentFields["items"][number] & {
  storeId: Types.ObjectId;
  deliveredAt: Date;
};

/** What a person has received, the latest delivery first. */
export async function deliveredItems(
  userId: Types.ObjectId,
  only: { storeId?: Types.ObjectId; productId?: Types.ObjectId },
): Promise<DeliveredItem[]> {
  const orders = await Order.find({ userId }).select("_id").lean();
  const shipments = await Shipment.find({
    orderId: trusted({ $in: orders.map((o) => o._id) }),
    ...(only.storeId && { storeId: only.storeId }),
    ...(only.productId && { "items.productId": only.productId }),
    status: "delivered",
  }).lean();
  return shipments
    .flatMap(({ storeId, items, history, updatedAt }) => {
      const deliveredAt =
        history.findLast((h) => h.status === "delivered")?.at ?? updatedAt;
      return items.map((item) => ({ ...item, storeId, deliveredAt }));
    })
    .filter((i) => !only.productId || i.productId.equals(only.productId))
    .sort((a, b) => b.deliveredAt.getTime() - a.deliveredAt.getTime());
}

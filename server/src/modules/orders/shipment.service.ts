import { randomInt } from "node:crypto";

import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { sendMail } from "../../lib/drivers/mail.js";
import { orderShippedEmail } from "../../lib/email-templates.js";
import { AppError, ConflictError, NotFoundError } from "../../lib/errors.js";
import { scheduleAuto } from "../autoprocess/auto-schedule.js";
import { notify } from "../notifications/notification.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { postEntry } from "../wallet/ledger.service.js";
import { Order } from "./order.model.js";
import { settleOrder, shipmentMoved } from "./order.service.js";
import { Shipment, type ShipmentFields } from "./shipment.model.js";

export const CARRIER = "Vendora Express";

/** A tracking number in the house format (PRD §4.13.1): `VX` + 10 digits. */
export const generateTrackingNumber = () =>
  `VX${String(randomInt(0, 10_000_000_000)).padStart(10, "0")}`;

/** The one step each status can take (PRD §4.13). */
const NEXT = {
  paid: "checking",
  checking: "sending",
  sending: "delivered",
} as const;
export type NextStatus = (typeof NEXT)[keyof typeof NEXT];

/** Who moves it: the store's seller, or auto-process (phase 11). */
export type ShipmentActor =
  { by: "seller"; userId: Types.ObjectId } | { by: "auto" };

async function ofStore(storeId: Types.ObjectId, shipmentId: string) {
  const s = await Shipment.findOne({ _id: shipmentId, storeId }).lean();
  if (!s) throw new NotFoundError("Shipment not found");
  return s;
}

const invalid = () =>
  new ConflictError("INVALID_TRANSITION", "It has moved on already");

/** Moves a shipment one step on (PRD §4.13, §4.13.1). `sending` takes the
 * number given, else the one saved; auto-process makes one when neither is
 * there. `delivered` releases the store's money (`sale_released`). */
export async function advanceShipment(
  storeId: Types.ObjectId,
  shipmentId: string,
  status: NextStatus,
  actor: ShipmentActor,
  trackingNumber?: string,
): Promise<void> {
  const found = await ofStore(storeId, shipmentId);
  const from = found.status;
  if (!(from in NEXT) || NEXT[from as keyof typeof NEXT] !== status) {
    throw invalid();
  }
  const now = new Date();
  let tracking: ShipmentFields["tracking"] | undefined;
  if (status === "sending") {
    const number =
      trackingNumber ??
      found.tracking?.number ??
      (actor.by === "auto" ? generateTrackingNumber() : null);
    if (!number) {
      throw new AppError(
        422,
        "TRACKING_REQUIRED",
        "Add a tracking number first",
      );
    }
    if (number !== found.tracking?.number) {
      tracking = { number, carrier: CARRIER, setAt: now, by: actor.by };
    }
  }
  await inTransaction(async (session) => {
    const s = await Shipment.findOneAndUpdate(
      { _id: found._id, status: from },
      {
        $set: { status, ...(tracking && { tracking }) },
        $unset: { autoAt: 1 },
        $push: {
          history: {
            status,
            at: now,
            by: actor.by,
            ...(actor.by === "seller" && { userId: actor.userId }),
          },
        },
      },
      { session, returnDocument: "after" },
    ).lean();
    // Someone else moved it meanwhile (the buyer cancelled, auto-process).
    if (!s) throw invalid();
    let orderStatus = "paid" as Awaited<ReturnType<typeof settleOrder>>;
    let releasedTo: Types.ObjectId | null = null;
    if (status === "delivered") {
      const store = await Store.findById(storeId)
        .select("isPlatform ownerId")
        .session(session)
        .lean();
      const owner = store?.isPlatform
        ? ("platform" as const)
        : (`store:${storeId.toHexString()}` as const);
      const ref = { orderId: s.orderId, shipmentId: s._id };
      for (const [bucket, amount] of [
        ["pending", -s.sellerNet],
        ["available", s.sellerNet],
      ] as const) {
        await postEntry(session, {
          owner,
          bucket,
          amount,
          kind: "sale_released",
          ref,
        });
      }
      await Store.updateOne(
        { _id: storeId },
        {
          $inc: {
            "stats.salesCount": s.items.reduce((n, i) => n + i.qty, 0),
          },
        },
        { session },
      );
      orderStatus = await settleOrder(s.orderId, session);
      // The seller didn't do it, so tell them (PRD §4.13, §4.19).
      if (actor.by === "auto") releasedTo = store?.ownerId ?? null;
    }
    const order = (await Order.findById(s.orderId)
      .select("userId number totals")
      .session(session)
      .lean())!;
    afterCommit(session, "shipment event", () =>
      shipmentMoved({
        shipmentId: s._id,
        storeId,
        status,
        order: { id: order._id, userId: order.userId, status: orderStatus },
      }),
    );
    // A step by hand cancels the pending job (it no-ops) and starts the
    // next timer from now (PRD §4.13).
    afterCommit(session, "auto-process", () =>
      status === "delivered"
        ? Promise.resolve()
        : scheduleAuto("shipment", s._id, status),
    );
    afterCommit(session, "shipment notice", async () => {
      const params = { number: order.number };
      const link = `/account/orders/${order._id.toHexString()}`;
      await notify(order.userId, {
        category: "orders",
        type: `shipment.${status}`,
        params,
        link,
      });
      if (status === "sending") await mailShipped(s, order);
      if (releasedTo) {
        await notify(releasedTo, {
          category: "seller",
          type: "shipment.released",
          params,
          link: `/seller/shipments/${s._id.toHexString()}`,
        });
      }
    });
  });
}

/** "Your order is on the way" (PRD §4.19), unless orders news is off. */
async function mailShipped(
  s: ShipmentFields,
  order: {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    number: string;
    totals: { total: number };
  },
): Promise<void> {
  const [user, store, shipments] = await Promise.all([
    User.findById(order.userId)
      .select("name email locale notificationPrefs")
      .lean(),
    Store.findById(s.storeId).select("name").lean(),
    Shipment.countDocuments({ orderId: order._id }),
  ]);
  if (!user?.notificationPrefs.orders) return;
  await sendMail({
    to: user.email,
    ...orderShippedEmail(
      {
        name: user.name.split(" ")[0]!,
        store: store?.name ?? "",
        number: order.number,
        orderId: order._id.toHexString(),
        partial: shipments > 1,
        arriveBy: s.arriveBy,
        total: order.totals.total,
        items: s.items,
      },
      user.locale,
    ),
  });
}

/** Saves the number the buyer will track it with (PRD §4.13.1). Never moves
 * the status or the auto-process timer. */
export async function setTracking(
  storeId: Types.ObjectId,
  shipmentId: string,
  number: string,
): Promise<void> {
  const { _id } = await ofStore(storeId, shipmentId);
  const { matchedCount } = await Shipment.updateOne(
    { _id, status: trusted({ $in: ["paid", "checking", "sending"] }) },
    {
      $set: {
        tracking: { number, carrier: CARRIER, setAt: new Date(), by: "seller" },
      },
    },
  );
  if (!matchedCount) throw invalid();
  const s = (await Shipment.findById(_id).select("status orderId").lean())!;
  const order = (await Order.findById(s.orderId)
    .select("userId status")
    .lean())!;
  await shipmentMoved({
    shipmentId: _id,
    storeId,
    status: s.status,
    order: { id: s.orderId, userId: order.userId, status: order.status },
  });
}

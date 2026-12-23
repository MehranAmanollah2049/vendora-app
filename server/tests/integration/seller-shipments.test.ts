import mongoose, { trusted } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import type { OrderDetail } from "../../src/modules/orders/order.types.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import type {
  SellerShipment,
  SellerShipmentRow,
} from "../../src/modules/seller/seller.types.js";
import { Account } from "../../src/modules/wallet/account.model.js";
import { LedgerEntry } from "../../src/modules/wallet/ledger-entry.model.js";
import { postToWallet } from "../../src/modules/wallet/ledger.service.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import {
  a,
  add,
  app,
  b,
  buyer,
  data,
  orderIn,
  pay,
  send,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { clearOutbox, lastMailTo, sentMail } from "../helpers/mail.js";

useTestDb();
let me: Buyer;
let seller: Jar;
const SELLER = "seller@example.com";
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  me = await buyer();
  const owner = await createUser({ email: SELLER });
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, SELLER);
  clearOutbox();
});

/** A paid wallet order with one shipment from Vendora (`a`) and one from the
 * seller's store (`b`); answers the seller's shipment id. */
async function paidOrder() {
  await inTransaction((session) =>
    postToWallet(session, me.user._id, {
      amount: 10_000_000,
      kind: "deposit",
      ref: {},
    }),
  );
  await add(me.jar, a);
  const cart = await add(me.jar, b);
  const { id } = orderIn(
    await pay(me, cart, { paymentMethod: "wallet" }).expect(201),
  );
  await settleAfterResponse();
  const res = await send(me.jar, "get", `/orders/${id}`, {});
  const order = (res.body as { data: { order: OrderDetail } }).data.order;
  const theirs = order.shipments.find(
    (s) => s.items[0]!.product.id === String(b.productId),
  )!;
  return { orderId: id, shipmentId: theirs.id };
}

const shipment = (res: { body: unknown }) =>
  (res.body as { data: SellerShipment }).data;
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;
const step = (id: string, status: string, trackingNumber?: string) =>
  send(seller, "post", `/seller/shipments/${id}/status`, {
    status,
    ...(trackingNumber && { trackingNumber }),
  });
const store = () =>
  Account.findOne({ owner: `store:${String(b.storeId)}` }).lean();

describe("GET /api/v1/seller/shipments", () => {
  it("lists the store's shipments by tab, with counts", async () => {
    const { shipmentId } = await paidOrder();
    const res = await send(seller, "get", "/seller/shipments", {}).expect(200);
    const body = res.body as {
      data: SellerShipmentRow[];
      meta: { total: number; counts: Record<string, number> };
    };
    expect(body.data[0]!.id).toBe(shipmentId);
    expect(body.data[0]).toMatchObject({
      status: "paid",
      buyer: { name: "Test Person", city: "Erbil" },
    });
    expect(body.meta.counts.active).toBe(body.meta.total);
    const none = await send(seller, "get", "/seller/shipments?q=nope0", {});
    expect((none.body as { meta: { total: number } }).meta.total).toBe(0);
  });

  it("is only for sellers, and only for their own store", async () => {
    await paidOrder();
    await send(me.jar, "get", "/seller/shipments", {}).expect(403);
    const vendoras = (await Shipment.findOne({
      storeId: trusted({ $ne: b.storeId }),
    }).lean())!;
    await send(
      seller,
      "get",
      `/seller/shipments/${String(vendoras._id)}`,
      {},
    ).expect(404);
  });

  it("points the new-shipment notification at the seller's page", async () => {
    const { shipmentId } = await paidOrder();
    const owner = (await User.findOne({ email: SELLER }).lean())!;
    const n = await Notification.findOne({ userId: owner._id }).lean();
    expect(n).toMatchObject({
      type: "shipment.created",
      link: `/seller/shipments/${shipmentId}`,
    });
  });
});

describe("POST /api/v1/seller/shipments/:id/status", () => {
  it("moves it step by step to delivered and releases the money", async () => {
    const { orderId, shipmentId } = await paidOrder();
    expect(errorCode(await step(shipmentId, "sending").expect(409))).toBe(
      "INVALID_TRANSITION",
    );
    await step(shipmentId, "checking").expect(200);
    expect(errorCode(await step(shipmentId, "sending").expect(422))).toBe(
      "TRACKING_REQUIRED",
    );
    const sent = shipment(
      await step(shipmentId, "sending", "vx-1234 56").expect(200),
    );
    expect(sent).toMatchObject({
      status: "sending",
      tracking: { number: "VX-1234 56", carrier: "Vendora Express" },
    });
    await settleAfterResponse();
    const mail = lastMailTo("person@example.com");
    expect(mail.subject).toMatch(/is on the way/);
    expect(mail.text).toContain(`/account/orders/${orderId}`);

    const { pending, available } = (await store())!;
    const done = shipment(await step(shipmentId, "delivered").expect(200));
    expect(done.history.map((h) => h.status)).toEqual([
      "paid",
      "checking",
      "sending",
      "delivered",
    ]);
    expect((await store())!).toMatchObject({
      pending: pending - done.sellerNet,
      available: available + done.sellerNet,
    });
    expect(
      await LedgerEntry.countDocuments({
        kind: "sale_released",
        "ref.shipmentId": shipmentId,
      }),
    ).toBe(2);
    // Vendora's shipment is still on its way.
    expect((await Order.findById(orderId).lean())!.status).toBe("paid");
    await settleAfterResponse();
    const types = (await Notification.find({ userId: me.user._id }).lean()).map(
      (n) => n.type,
    );
    expect(types).toEqual(
      expect.arrayContaining([
        "shipment.checking",
        "shipment.sending",
        "shipment.delivered",
      ]),
    );
    await step(shipmentId, "delivered").expect(409);
  });

  it("delivers a demo shipment that is on its way", async () => {
    const demo = (await Shipment.findOne({
      storeId: b.storeId,
      status: trusted({ $in: ["paid", "checking", "sending"] }),
    }).lean())!;
    const id = demo._id.toHexString();
    const { available } = (await store())!;
    for (const status of ["checking", "sending", "delivered"].slice(
      ["paid", "checking", "sending"].indexOf(demo.status),
    )) {
      await step(id, status, "VX0000000002").expect(200);
    }
    expect((await store())!.available).toBe(available + demo.sellerNet);
  });

  it("uses the number saved earlier, and skips the email when orders news is off", async () => {
    const { shipmentId } = await paidOrder();
    await send(seller, "patch", `/seller/shipments/${shipmentId}/tracking`, {
      trackingNumber: "x",
    }).expect(422);
    await send(seller, "patch", `/seller/shipments/${shipmentId}/tracking`, {
      trackingNumber: "VX0000000001",
    }).expect(200);
    await User.updateOne(
      { _id: me.user._id },
      { "notificationPrefs.orders": false },
    );
    await step(shipmentId, "checking").expect(200);
    const sent = shipment(await step(shipmentId, "sending").expect(200));
    expect(sent.tracking?.number).toBe("VX0000000001");
    await settleAfterResponse();
    expect(sentMail()).toHaveLength(0);
  });
});

describe("POST /api/v1/seller/shipments/:id/cancel", () => {
  it("refunds the buyer and tells them, only before it is sent", async () => {
    const { shipmentId } = await paidOrder();
    const before = (await store())!.pending;
    const { sellerNet } = (await Shipment.findById(shipmentId).lean())!;
    const res = await send(
      seller,
      "post",
      `/seller/shipments/${shipmentId}/cancel`,
      { reason: "out_of_stock" },
    ).expect(200);
    expect(shipment(res).history.at(-1)).toMatchObject({
      status: "cancelled",
      by: "seller",
    });
    expect((await store())!.pending).toBe(before - sellerNet);
    await settleAfterResponse();
    expect(
      await Notification.exists({
        userId: me.user._id,
        type: "shipment.cancelled",
      }),
    ).toBeTruthy();
    await send(seller, "post", `/seller/shipments/${shipmentId}/cancel`, {
      reason: "out_of_stock",
    }).expect(409);
  });
});

describe("GET /api/v1/seller/tracking-number", () => {
  it("makes a number in the house format", async () => {
    const res = await send(seller, "get", "/seller/tracking-number", {});
    expect(
      (res.body as { data: { trackingNumber: string } }).data.trackingNumber,
    ).toMatch(/^VX\d{10}$/);
  });
});

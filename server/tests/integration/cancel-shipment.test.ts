import mongoose from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { DiscountCode } from "../../src/modules/discounts/discount-code.model.js";
import { Redemption } from "../../src/modules/discounts/redemption.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import type { OrderDetail } from "../../src/modules/orders/order.types.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import {
  Account,
  type AccountOwner,
} from "../../src/modules/wallet/account.model.js";
import { LedgerEntry } from "../../src/modules/wallet/ledger-entry.model.js";
import { postToWallet } from "../../src/modules/wallet/ledger.service.js";
import {
  a,
  add,
  b,
  buyer,
  data,
  orderIn,
  pay,
  send,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let me: Buyer;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  me = await buyer();
});

const FUNDS = 10_000_000;
const topUp = (user: Buyer["user"], amount: number) =>
  inTransaction((session) =>
    postToWallet(session, user._id, { amount, kind: "deposit", ref: {} }),
  );
const balance = async (owner: AccountOwner) =>
  (await Account.findOne({ owner }).lean()) ?? { available: 0, pending: 0 };
const detail = (res: { body: unknown }) =>
  (res.body as { data: { order: OrderDetail } }).data.order;
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;

/** A paid wallet order with one shipment from Vendora (`a`) and one from a
 * seller (`b`). */
async function paidOrder() {
  await topUp(me.user, FUNDS);
  await add(me.jar, a, 2);
  const cart = await add(me.jar, b);
  const { id } = orderIn(
    await pay(me, cart, { paymentMethod: "wallet" }).expect(201),
  );
  const order = detail(await send(me.jar, "get", `/orders/${id}`, {}));
  const ofStore = (offer: typeof a) =>
    order.shipments.find(
      (s) => s.items[0]!.product.id === String(offer.productId),
    )!;
  return { id, order, cart, mine: ofStore(a), theirs: ofStore(b) };
}
const cancel = (shipmentId: string, reason = "changed_mind", jar = me.jar) =>
  send(jar, "post", `/shipments/${shipmentId}/cancel`, { reason });

/** Every balance is the sum of its entries. */
async function expectBalanced() {
  const entries = await LedgerEntry.find().lean();
  for (const account of await Account.find().lean()) {
    for (const bucket of ["available", "pending"] as const) {
      const sum = entries
        .filter((e) => e.accountId.equals(account._id) && e.bucket === bucket)
        .reduce((total, e) => total + e.amount, 0);
      expect(account[bucket]).toBe(sum);
    }
  }
}

describe("GET /api/v1/orders/:id, for the order page", () => {
  it("shows each shipment's steps, money and items", async () => {
    const { order, cart, theirs } = await paidOrder();
    expect(order).toMatchObject({
      status: "paid",
      refunded: 0,
      totals: { total: cart.totals.total, shipping: cart.totals.shipping },
    });
    expect(theirs).toMatchObject({
      status: "paid",
      tracking: null,
      items: [
        {
          qty: 1,
          unitPrice: b.price,
          product: { slug: expect.any(String) as string },
        },
      ],
    });
    expect(theirs.history.at(-1)).toMatchObject({ status: "paid" });
    expect(order.shipments.reduce((sum, s) => sum + s.paid, 0)).toBe(
      cart.totals.total,
    );
  });

  it("shows the tracking number once it is sent", async () => {
    const { id, mine } = await paidOrder();
    const tracking = {
      number: "VX123",
      carrier: "Vendora Express",
      setAt: new Date(),
      by: "auto",
    };
    await Shipment.updateOne({ _id: mine.id }, { $set: { tracking } });
    let order = detail(await send(me.jar, "get", `/orders/${id}`, {}));
    expect(order.shipments.find((s) => s.id === mine.id)!.tracking).toBeNull();
    await Shipment.updateOne({ _id: mine.id }, { $set: { status: "sending" } });
    order = detail(await send(me.jar, "get", `/orders/${id}`, {}));
    expect(order.shipments.find((s) => s.id === mine.id)!.tracking).toEqual({
      number: "VX123",
      carrier: "Vendora Express",
    });
  });
});

describe("POST /api/v1/shipments/:id/cancel", () => {
  it("refunds the wallet, restocks and reverses the sale at once", async () => {
    const { id, theirs } = await paidOrder();
    const store: AccountOwner = `store:${String(b.storeId)}`;
    const before = {
      wallet: (await balance(`user:${me.user.id}`)).available,
      store: (await balance(store)).pending,
      platform: (await balance("platform")).available,
      stock: (await Offer.findById(b._id).lean())!.stock,
      sales: (await Product.findById(b.productId).lean())!.stats.salesCount,
    };
    const sold = (await Shipment.findById(theirs.id).lean())!;
    const publish = vi.spyOn(realtime(), "publish");

    const order = detail(await cancel(theirs.id).expect(200));
    await settleAfterResponse();
    expect(order).toMatchObject({ status: "paid", refunded: theirs.paid });
    const after = order.shipments.find((s) => s.id === theirs.id)!;
    expect(after.status).toBe("cancelled");
    expect(after.history.at(-1)).toMatchObject({
      status: "cancelled",
      by: "buyer",
    });
    expect((await balance(`user:${me.user.id}`)).available).toBe(
      before.wallet + theirs.paid,
    );
    expect((await balance(store)).pending).toBe(before.store - sold.sellerNet);
    expect((await balance("platform")).available).toBe(
      before.platform - sold.commission - sold.shippingFee,
    );
    expect((await Offer.findById(b._id).lean())!.stock).toBe(before.stock + 1);
    expect((await Product.findById(b.productId).lean())!.stats.salesCount).toBe(
      before.sales - 1,
    );
    await expectBalanced();
    const events = publish.mock.calls.map(([, event, body]) => [event, body]);
    expect(events).toEqual(
      expect.arrayContaining([
        ["wallet.updated", {}],
        ["order.updated", { id, status: "paid" }],
        ["queue.updated", { kind: "shipment" }],
      ]),
    );
    publish.mockRestore();
    // The store hears the buyer gave up on it.
    const { ownerId } = (await Store.findById(b.storeId).lean())!;
    expect(
      await Notification.findOne({ userId: ownerId }).sort({ _id: -1 }).lean(),
    ).toMatchObject({
      category: "seller",
      type: "shipment.buyer_cancelled",
      link: `/seller/shipments/${theirs.id}`,
    });
  });

  it("cancels the order and frees its code with the last shipment", async () => {
    await DiscountCode.create({
      code: "TEST10",
      type: "percent",
      value: 10,
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 60 * 60_000),
    });
    await topUp(me.user, FUNDS);
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    await send(me.jar, "post", "/cart/discount", { code: "TEST10" });
    const { id } = orderIn(
      await pay(me, cart, {
        paymentMethod: "wallet",
        discountCode: "TEST10",
        total: cart.totals.total - Math.round((a.price + b.price) / 10),
      }).expect(201),
    );
    const { shipments } = detail(
      await send(me.jar, "get", `/orders/${id}`, {}),
    );
    await cancel(shipments[0]!.id).expect(200);
    expect(await Redemption.countDocuments()).toBe(1);
    const order = detail(await cancel(shipments[1]!.id, "other").expect(200));
    expect(order.status).toBe("cancelled");
    expect(await Redemption.countDocuments()).toBe(0);
    expect(
      (await DiscountCode.findOne({ code: "TEST10" }).lean())!.usedCount,
    ).toBe(0);
    expect((await balance(`user:${me.user.id}`)).available).toBe(FUNDS);
    expect(order.refunded).toBe(order.total);
    await expectBalanced();
  });

  it("refunds once, however many times it is sent", async () => {
    const { mine, order } = await paidOrder();
    const all = await Promise.all([1, 2, 3].map(() => cancel(mine.id)));
    expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await balance(`user:${me.user.id}`)).available).toBe(
      FUNDS - order.total + mine.paid,
    );
    await expectBalanced();
  });

  it("can't cancel once it is sent, nor an unpaid one", async () => {
    const { mine } = await paidOrder();
    await Shipment.updateOne({ _id: mine.id }, { $set: { status: "sending" } });
    expect(errorCode(await cancel(mine.id).expect(409))).toBe(
      "SHIPMENT_NOT_CANCELLABLE",
    );
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    const unpaid = await Shipment.findOne({ orderId: id }).lean();
    await cancel(unpaid!._id.toHexString()).expect(409);
  });

  it("is the buyer's own, with a reason from the list", async () => {
    const { mine } = await paidOrder();
    const other = await buyer("other@example.com");
    await cancel(mine.id, "changed_mind", other.jar).expect(404);
    await cancel(new mongoose.Types.ObjectId().toHexString()).expect(404);
    await cancel(mine.id, "because").expect(422);
    await send(me.jar, "post", `/shipments/${mine.id}/cancel`, {}).expect(422);
    expect((await Shipment.findById(mine.id).lean())!.status).toBe("paid");
  });
});

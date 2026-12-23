import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { payments } from "../../src/lib/drivers/payment.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import type { PublicCart } from "../../src/modules/cart/cart.types.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { DiscountCode } from "../../src/modules/discounts/discount-code.model.js";
import { split } from "../../src/modules/discounts/discount.service.js";
import { Redemption } from "../../src/modules/discounts/redemption.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { closeUnpaidOrder } from "../../src/modules/orders/order.service.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import type {
  CheckoutResult,
  OrderDetail,
} from "../../src/modules/orders/order.types.js";
import { confirmPayment } from "../../src/modules/orders/payment.service.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import {
  Account,
  type AccountOwner,
} from "../../src/modules/wallet/account.model.js";
import { LedgerEntry } from "../../src/modules/wallet/ledger-entry.model.js";
import {
  postEntry,
  postToWallet,
} from "../../src/modules/wallet/ledger.service.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { type Jar } from "../helpers/auth.js";
import {
  a,
  add,
  app,
  b,
  buyer,
  data,
  held,
  orderIn,
  pay,
  send,
  vendora,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN, TEST_ENV } from "../setup.js";

useTestDb();
let me: Buyer;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  me = await buyer();
});

const topUp = (user: Buyer["user"], amount: number) =>
  inTransaction((session) =>
    postToWallet(session, user._id, { amount, kind: "deposit", ref: {} }),
  );
const accountOf = (owner: AccountOwner) => Account.findOne({ owner }).lean();
const walletBalance = async ({ user }: Buyer) =>
  (await accountOf(`user:${user.id}`))?.available ?? 0;

/** Every balance is the sum of its entries, and what the order moved is what
 * was paid for it. */
async function expectBalanced(orderId: string, paid: number) {
  const entries = await LedgerEntry.find().lean();
  for (const account of await Account.find().lean()) {
    for (const bucket of ["available", "pending"] as const) {
      const sum = entries
        .filter((e) => e.accountId.equals(account._id) && e.bucket === bucket)
        .reduce((total, e) => total + e.amount, 0);
      expect(account[bucket]).toBe(sum);
    }
  }
  const received = entries
    .filter((e) => e.ref.orderId?.equals(orderId) && e.kind !== "order_payment")
    .reduce((total, e) => total + e.amount, 0);
  expect(received).toBe(paid);
}

const hook = (id: string, intentId: string, password?: string) =>
  request(app)
    .post("/api/v1/webhooks/mockgateway")
    .set("X-API-Key", password ?? TEST_ENV.MOCKGATEWAY_WEBHOOK_SECRET!)
    .send({
      id,
      object: "event",
      type: "payment_intent.succeeded",
      data: { object: { id: intentId, amount: 1 } },
    });
const intentOf = async (orderId: string) =>
  (await Order.findById(orderId).lean())!.payment.intentId!;

describe("paying from the wallet", () => {
  it("pays at once: money, stock, sales and the cart move together", async () => {
    await topUp(me.user, 10_000_000);
    await add(me.jar, a, 2);
    const cart = await add(me.jar, b);
    const publish = vi.spyOn(realtime(), "publish");
    const sales = async () =>
      (await Product.findById(a.productId).lean())!.stats.salesCount;
    const before = await sales();
    // The demo's shipments on their way already hold some pending money.
    const storeBefore = (await accountOf(`store:${String(b.storeId)}`))!;
    const platformBefore = (await accountOf("platform"))!;

    const res = await pay(me, cart, { paymentMethod: "wallet" }).expect(201);
    await settleAfterResponse();
    const { order, paymentUrl } = (res.body as { data: CheckoutResult }).data;
    expect(order.status).toBe("paid");
    expect(paymentUrl).toBeUndefined();
    const { total } = cart.totals;
    expect(await walletBalance(me)).toBe(10_000_000 - total);
    await expectBalanced(order.id, total);

    const shipments = await Shipment.find({ orderId: order.id }).lean();
    expect(shipments.map((s) => s.status)).toEqual(["paid", "paid"]);
    const sold = shipments.find((s) => s.storeId.equals(b.storeId))!;
    expect(await accountOf(`store:${String(b.storeId)}`)).toMatchObject({
      available: storeBefore.available,
      pending: storeBefore.pending + sold.sellerNet,
    });
    expect(await accountOf("platform")).toMatchObject({
      available:
        platformBefore.available + sold.commission + cart.totals.shipping,
      pending: platformBefore.pending + 2 * a.price,
    });

    expect(await Offer.findById(a._id).lean()).toMatchObject({
      stock: a.stock - 2,
      reserved: 0,
    });
    expect(await sales()).toBe(before + 2);
    const left = await send(me.jar, "get", "/cart", {}).expect(200);
    expect((left.body as { data: PublicCart }).data.shipments).toEqual([]);
    const events = publish.mock.calls.map(([, event]) => event);
    expect(events).toEqual(
      expect.arrayContaining(["wallet.updated", "order.updated"]),
    );
    publish.mockRestore();

    const wallet = await send(me.jar, "get", "/wallet", {}).expect(200);
    expect((wallet.body as { data: unknown }).data).toMatchObject({
      balance: 10_000_000 - total,
    });
    expect(await closeUnpaidOrder(order.id, "expired")).toBe(false);
  });

  it("changes nothing when the balance is too low", async () => {
    const cart = await add(me.jar, a);
    await topUp(me.user, cart.totals.total - 1);
    const res = await pay(me, cart, { paymentMethod: "wallet" }).expect(409);
    expect(res.body).toMatchObject({ error: { code: "INSUFFICIENT_FUNDS" } });
    expect(await held(a)).toBe(0);
    expect(await Order.countDocuments({ userId: me.user._id })).toBe(0);
    expect(await walletBalance(me)).toBe(cart.totals.total - 1);
  });

  it("never spends the same money twice", async () => {
    const cart = await add(me.jar, a);
    await topUp(me.user, cart.totals.total);
    const all = await Promise.all(
      [1, 2, 3].map(() => pay(me, cart, { paymentMethod: "wallet" })),
    );
    expect(all.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await walletBalance(me)).toBe(0);
  });
});

describe("paying by card", () => {
  it("waits for the payment, then counts it once however it is told", async () => {
    const cart = await add(me.jar, b);
    const key = randomUUID();
    const res = await pay(me, cart, { key }).expect(201);
    const { order, paymentUrl } = (res.body as { data: CheckoutResult }).data;
    expect(order.status).toBe("pending_payment");
    expect(paymentUrl).toBe(`${APP_ORIGIN}/checkout/result?order=${order.id}`);
    const intentId = await intentOf(order.id);
    // Not paid yet: Pay again leads to the same payment.
    const unpaid = vi
      .spyOn(payments(), "retrieveIntent")
      .mockResolvedValueOnce({
        id: intentId,
        amount: 0,
        status: "requires_payment",
      });
    const again = await pay(me, cart, { key }).expect(201);
    unpaid.mockRestore();
    expect((again.body as { data: CheckoutResult }).data.paymentUrl).toBe(
      paymentUrl,
    );

    const verify = `/orders/${order.id}/payment/verify`;
    const other = await buyer("other@example.com");
    await send(other.jar, "post", verify, {}).expect(404);
    const [checked] = await Promise.all([
      send(me.jar, "post", verify, {}).expect(200),
      hook("evt_1", intentId).expect(200),
      hook("evt_1", intentId).expect(200),
      hook("evt_2", intentId).expect(200),
    ]);
    expect(orderIn(checked).status).toBe("paid");
    await expectBalanced(order.id, cart.totals.total);
    expect(await walletBalance(me)).toBe(0);
    expect(await Offer.findById(b._id).lean()).toMatchObject({
      stock: b.stock - 1,
      reserved: 0,
    });
  });

  it("never sends them to pay again for what they paid unheard of", async () => {
    const cart = await add(me.jar, a);
    const key = randomUUID();
    const { id } = orderIn(await pay(me, cart, { key }).expect(201));
    // No webhook, no return page: only Pay again.
    const res = await pay(me, cart, { key }).expect(201);
    const { order, paymentUrl } = (res.body as { data: CheckoutResult }).data;
    expect(order).toMatchObject({ id, status: "paid" });
    expect(paymentUrl).toBeUndefined();
    expect(await Order.countDocuments({ userId: me.user._id })).toBe(1);
  });

  it("refuses a webhook without the password", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    await hook("evt_1", await intentOf(id), "wrong").expect(401);
    await hook("evt_1", await intentOf(id), "").expect(401);
    expect((await Order.findById(id).lean())!.status).toBe("pending_payment");
  });

  it("follows every result of the payment page, and pays once it succeeds", async () => {
    const cart = await add(me.jar, a);
    const key = randomUUID();
    const first = (await pay(me, cart, { key }).expect(201)).body as {
      data: CheckoutResult;
    };
    const { id } = first.data.order;
    expect(first.data.order.paymentStatus).toBe("pending");
    const intentId = await intentOf(id);
    const intent = (await payments().retrieveIntent(intentId))!;
    const retrieve = vi.spyOn(payments(), "retrieveIntent");
    const event = (eventId: string, type: string) =>
      request(app)
        .post("/api/v1/webhooks/mockgateway")
        .set("X-API-Key", TEST_ENV.MOCKGATEWAY_WEBHOOK_SECRET!)
        .send({ id: eventId, type, data: { object: { id: intentId } } })
        .expect(200);
    const payment = async () => (await Order.findById(id).lean())!.payment;
    const retry = () =>
      send(me.jar, "post", `/orders/${id}/payment/retry`, {}).expect(200);

    // Declined: the same page can be tried again.
    retrieve.mockResolvedValue({ ...intent, status: "requires_payment" });
    await event("evt_1", "payment_intent.payment_failed");
    expect((await payment()).status).toBe("failed");
    expect(
      ((await retry()).body as { data: CheckoutResult }).data.paymentUrl,
    ).toBe(first.data.paymentUrl);

    // 3D Secure, processing or authorised: no second page, it could charge twice.
    retrieve.mockResolvedValue({ ...intent, status: "pending" });
    await event("evt_2", "payment_intent.processing");
    expect((await payment()).status).toBe("processing");
    const waiting = (await retry()).body as { data: CheckoutResult };
    expect(waiting.data.paymentUrl).toBeUndefined();
    expect(waiting.data.order).toMatchObject({
      status: "pending_payment",
      paymentStatus: "processing",
    });
    const sameKey = (await pay(me, cart, { key }).expect(201)).body as {
      data: CheckoutResult;
    };
    expect(sameKey.data.paymentUrl).toBeUndefined();

    // Canceled: a new payment replaces it.
    retrieve.mockResolvedValue({ ...intent, status: "canceled" });
    const fresh = (await retry()).body as { data: CheckoutResult };
    expect(fresh.data.paymentUrl).toBeDefined();
    expect(fresh.data.order.paymentStatus).toBe("pending");
    expect(await intentOf(id)).not.toBe(intentId);

    retrieve.mockRestore();
    await hook("evt_3", await intentOf(id)).expect(200);
    expect(await payment()).toMatchObject({ status: "paid" });
    expect((await Order.findById(id).lean())!.status).toBe("paid");
  });

  it("believes the provider, not the event", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    const intentId = await intentOf(id);
    const intent = (await payments().retrieveIntent(intentId))!;
    const retrieve = vi.spyOn(payments(), "retrieveIntent");
    const status = async () => (await Order.findById(id).lean())!.status;

    retrieve.mockResolvedValue({ ...intent, status: "requires_payment" });
    await hook("evt_1", intentId).expect(200);
    expect(await status()).toBe("pending_payment");
    retrieve.mockResolvedValue({ ...intent, amount: intent.amount - 1 });
    await hook("evt_2", intentId).expect(200);
    expect(await status()).toBe("pending_payment");
    retrieve.mockRestore();
    await hook("evt_3", intentId).expect(200);
    expect(await status()).toBe("paid");
  });

  it("keeps the order when the provider is down, for the same key", async () => {
    const cart = await add(me.jar, a);
    const create = vi
      .spyOn(payments(), "createIntent")
      .mockRejectedValueOnce(new Error("down"));
    const key = randomUUID();
    await pay(me, cart, { key }).expect(500);
    const { data } = (await pay(me, cart, { key }).expect(201)).body as {
      data: CheckoutResult;
    };
    create.mockRestore();
    expect(data.paymentUrl).toBeDefined();
    expect(await held(a)).toBe(1);
  });

  it.each(["expired", "cancelled"] as const)(
    "puts money that comes after it was %s into the wallet, once",
    async (status) => {
      const cart = await add(me.jar, a);
      const { id } = orderIn(await pay(me, cart));
      await closeUnpaidOrder(id, status);
      const intentId = await intentOf(id);
      await Promise.all([confirmPayment(intentId), confirmPayment(intentId)]);
      expect(await walletBalance(me)).toBe(cart.totals.total);
      expect((await Order.findById(id).lean())!.status).toBe(status);
      expect(await Offer.findById(a._id).lean()).toMatchObject({
        stock: a.stock,
        reserved: 0,
      });
    },
  );
});

describe("discount codes", () => {
  const code = (more: object = {}) =>
    DiscountCode.create({
      code: "TEST10",
      type: "percent",
      value: 10,
      startsAt: new Date(Date.now() - 60_000),
      endsAt: new Date(Date.now() + 60 * 60_000),
      ...more,
    });
  const preview = (jar: Jar, text = "test10") =>
    send(jar, "post", "/cart/discount", { code: text });
  const errorIn = (res: { body: unknown }) =>
    (res.body as { error: { code: string; details?: object } }).error;

  it("takes ours off what the platform earns, not the seller", async () => {
    await code();
    await topUp(me.user, 10_000_000);
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    const amount = Math.round((a.price + b.price) / 10);
    const shown = await preview(me.jar, " test10 ").expect(200);
    expect(shown.body).toEqual({
      data: {
        code: "TEST10",
        amount,
        type: "percent",
        value: 10,
        maxDiscount: null,
        itemCount: 2,
        storeName: null,
      },
    });
    // The buyer hadn't seen the discount.
    const discountCode = "TEST10";
    await pay(me, cart, { discountCode }).expect(409);

    const total = cart.totals.total - amount;
    const paid = { discountCode, total, paymentMethod: "wallet" };
    const order = orderIn(await pay(me, cart, paid).expect(201));
    expect(order.total).toBe(total);
    await expectBalanced(order.id, total);
    const shipments = await Shipment.find({ orderId: order.id }).lean();
    expect(shipments.reduce((n, s) => n + s.platformDiscount, 0)).toBe(amount);
    const sold = shipments.find((s) => s.storeId.equals(b.storeId))!;
    expect(sold.sellerNet).toBe(b.price - Math.round(b.price * 0.05));
    expect(await DiscountCode.findOne().sort({ usedCount: -1 })).toMatchObject({
      code: "TEST10",
      usedCount: 1,
    });
    await add(me.jar, a);
    expect(errorIn(await preview(me.jar)).code).toBe("CODE_USER_LIMIT");
  });

  it("takes a seller's off their own items and earnings", async () => {
    await code({ storeId: b.storeId, type: "fixed", value: 500 });
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    const body = { discountCode: "TEST10", total: cart.totals.total - 500 };
    const { id } = orderIn(await pay(me, cart, body).expect(201));
    const own = await Shipment.findOne({ orderId: id, storeId: b.storeId });
    const commission = Math.round((b.price - 500) * 0.05);
    expect(own).toMatchObject({
      sellerDiscount: 500,
      platformDiscount: 0,
      commission,
      sellerNet: b.price - 500 - commission,
    });
    // An order that ends gives the code back.
    await closeUnpaidOrder(id, "expired");
    expect(await Redemption.countDocuments()).toBe(0);
    expect((await DiscountCode.findOne({ code: "TEST10" }))!.usedCount).toBe(0);
  });

  it("can take the platform below zero, never a store", async () => {
    // The demo platform has earned commission: start it from nothing.
    const earned = (await accountOf("platform"))?.available ?? 0;
    await inTransaction((session) =>
      postEntry(session, {
        owner: "platform",
        bucket: "available",
        amount: -earned,
        kind: "admin_adjustment",
        ref: {},
      }),
    );
    await code({ value: 90 });
    await topUp(me.user, 10_000_000);
    const cart = await add(me.jar, b);
    const amount = Math.round((b.price * 90) / 100);
    const total = cart.totals.total - amount;
    const paid = { discountCode: "TEST10", total, paymentMethod: "wallet" };
    const { id } = orderIn(await pay(me, cart, paid).expect(201));
    await expectBalanced(id, total);
    expect((await accountOf("platform"))!.available).toBeLessThan(0);
  });

  it("says why it can't be used", async () => {
    await add(me.jar, b);
    const product = (await Product.findById(b.productId).lean())!;
    const other = data.categories.find(
      (c) =>
        !c._id.equals(product.categoryId) &&
        data.products.some((p) => p.categoryId.equals(c._id)),
    )!;
    const past = new Date(Date.now() - 1000);
    const later = new Date(Date.now() + 60_000);
    const cases: [string, object][] = [
      ["CODE_NOT_FOUND", { isActive: false }],
      ["CODE_NOT_STARTED", { startsAt: later }],
      ["CODE_EXPIRED", { endsAt: past }],
      ["CODE_USED_UP", { totalLimit: 3, usedCount: 3 }],
      ["CODE_NO_ELIGIBLE_ITEMS", { scope: { platformOnly: true } }],
      ["CODE_NO_ELIGIBLE_ITEMS", { storeId: vendora._id }],
      ["CODE_NO_ELIGIBLE_ITEMS", { scope: { categoryIds: [other._id] } }],
      ["CODE_NO_ELIGIBLE_ITEMS", { scope: { brandIds: [other._id] } }],
      ["CODE_MIN_SUBTOTAL", { minSubtotal: b.price + 100 }],
    ];
    for (const [reason, more] of cases) {
      const { _id } = await code(more);
      const error = errorIn(await preview(me.jar).expect(409));
      expect(error.code).toBe(reason);
      if (reason === "CODE_MIN_SUBTOTAL") {
        expect(error.details).toEqual({ missing: 100 });
      }
      await DiscountCode.deleteOne({ _id });
    }
    const leaf = data.categories.find((c) => c._id.equals(product.categoryId))!;
    await code({
      maxDiscount: 1,
      scope: { categoryIds: [leaf.ancestors[0]], brandIds: [product.brandId] },
    });
    expect((await preview(me.jar).expect(200)).body).toMatchObject({
      data: { amount: 1, maxDiscount: 1 },
    });
    await preview(me.jar, "").expect(422);
    await request(app)
      .post("/api/v1/cart/discount")
      .set("Origin", APP_ORIGIN)
      .send({ code: "TEST10" })
      .expect(401);
  });

  it("never passes its limit, to many at once", async () => {
    await code({ totalLimit: 2 });
    const buyers = [me];
    for (let i = 0; i < 3; i++) buyers.push(await buyer(`c${i}@example.com`));
    const carts = await Promise.all(buyers.map((x) => add(x.jar, a)));
    const all = await Promise.all(
      buyers.map((x, i) =>
        pay(x, carts[i]!, {
          discountCode: "TEST10",
          total: carts[i]!.totals.total - Math.round(a.price / 10),
        }),
      ),
    );
    expect(all.map((r) => r.status).sort()).toEqual([201, 201, 409, 409]);
    expect(await held(a)).toBe(2);
  });

  it("splits to the cent, and never more than a part", () => {
    expect(split(2000, [667, 667, 667]).sort()).toEqual([666, 667, 667]);
    expect(split(10, [1, 99])).toEqual([0, 10]);
    expect(split(2001, [667, 667, 667])).toEqual([667, 667, 667]);
  });
});

describe("the result page", () => {
  const detail = (res: { body: unknown }) =>
    (res.body as { data: { order: OrderDetail } }).data.order;

  it("shows the buyer's own order, with what it waits for", async () => {
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    const { id } = orderIn(await pay(me, cart));
    const other = await buyer("other@example.com");
    await send(other.jar, "get", `/orders/${id}`, {}).expect(404);

    const order = detail(
      await send(me.jar, "get", `/orders/${id}`, {}).expect(200),
    );
    expect(order).toMatchObject({
      id,
      status: "pending_payment",
      paymentMethod: "gateway",
      paidAt: null,
      total: cart.totals.total,
      address: { label: "Home", line1: "60 Meter St" },
      paymentUrl: `${APP_ORIGIN}/checkout/result?order=${id}`,
    });
    expect(order.shipments.map((s) => s.store.isPlatform).sort()).toEqual([
      false,
      true,
    ]);
    expect(order.shipments[0]!.items[0]).toMatchObject({ qty: 1 });
    expect(Date.parse(order.shipments[0]!.arriveBy)).toBeGreaterThan(0);
  });

  it("cancels an unpaid order and gives its items back, once", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    const other = await buyer("other@example.com");
    await send(other.jar, "post", `/orders/${id}/cancel`, {}).expect(404);
    const [first, second] = await Promise.all([
      send(me.jar, "post", `/orders/${id}/cancel`, {}).expect(200),
      send(me.jar, "post", `/orders/${id}/cancel`, {}).expect(200),
    ]);
    expect(orderIn(first).status).toBe("cancelled");
    expect(orderIn(second).status).toBe("cancelled");
    expect(await held(a)).toBe(0);
    const order = detail(await send(me.jar, "get", `/orders/${id}`, {}));
    expect(order.paymentUrl).toBeUndefined();
  });

  it("leaves a paid order as it is", async () => {
    await topUp(me.user, 10_000_000);
    const cart = await add(me.jar, a);
    const { id } = orderIn(await pay(me, cart, { paymentMethod: "wallet" }));
    const res = await send(me.jar, "post", `/orders/${id}/cancel`, {}).expect(
      200,
    );
    expect(orderIn(res).status).toBe("paid");
  });
});

describe("notifications", () => {
  const typesOf = async (userId: mongoose.Types.ObjectId) =>
    (await Notification.find({ userId }).lean())
      .filter((n) => n.category !== "security")
      .map((n) => n.type)
      .sort();

  it("tells the buyer it is paid, and each seller of a new shipment", async () => {
    await topUp(me.user, 10_000_000);
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    await pay(me, cart, { paymentMethod: "wallet" }).expect(201);
    await settleAfterResponse();
    expect(await typesOf(me.user._id)).toEqual(["order.paid"]);
    const seller = data.stores.find((s) => s._id.equals(b.storeId))!;
    expect(await typesOf(seller.ownerId!)).toContain("shipment.created");
  });

  it("tells the buyer when time ran out, and when money came too late", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    await closeUnpaidOrder(id, "expired");
    await confirmPayment(await intentOf(id));
    await settleAfterResponse();
    expect(await typesOf(me.user._id)).toEqual([
      "order.expired",
      "order.refunded",
    ]);
  });

  it("says nothing to a buyer who cancelled", async () => {
    const { id } = orderIn(await pay(me, await add(me.jar, a)));
    await closeUnpaidOrder(id, "cancelled");
    await settleAfterResponse();
    expect(await typesOf(me.user._id)).toEqual([]);
  });
});

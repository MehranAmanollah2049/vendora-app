import { randomUUID } from "node:crypto";

import { Types } from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { inTransaction } from "../../src/lib/after-commit.js";
import { payments } from "../../src/lib/drivers/payment.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { Account } from "../../src/modules/wallet/account.model.js";
import { Deposit } from "../../src/modules/wallet/deposit.model.js";
import type { PublicDeposit } from "../../src/modules/wallet/deposit.service.js";
import { LedgerEntry } from "../../src/modules/wallet/ledger-entry.model.js";
import { postToWallet } from "../../src/modules/wallet/ledger.service.js";
import type { Transaction } from "../../src/modules/wallet/wallet.types.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import { app, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN, TEST_ENV } from "../setup.js";

useTestDb();
afterEach(() => vi.restoreAllMocks());
let jar: Jar;
let userId: Types.ObjectId;
beforeEach(async () => {
  userId = (await createUser())._id;
  jar = await signIn(app);
});

const deposit = (amount: unknown, key: string = randomUUID()) =>
  send(jar, "post", "/wallet/deposits", { amount }, { "Idempotency-Key": key });
const balance = async () =>
  (await Account.findOne({ owner: `user:${userId.toHexString()}` }).lean())
    ?.available ?? 0;
const hook = (id: string, intentId: string) =>
  request(app)
    .post("/api/v1/webhooks/mockgateway")
    .set("X-API-Key", TEST_ENV.MOCKGATEWAY_WEBHOOK_SECRET!)
    .send({
      id,
      type: "payment_intent.succeeded",
      data: { object: { id: intentId } },
    });
/** The gateway hasn't been paid yet. */
const unpaid = () =>
  vi
    .spyOn(payments(), "retrieveIntent")
    .mockImplementation((id) =>
      Promise.resolve({ id, amount: 2500, status: "requires_payment" }),
    );

/** The typed answers. */
type Made = { deposit: PublicDeposit; paymentUrl?: string };
type Page = {
  data: Transaction[];
  meta: { total: number; empty: boolean };
};
const made = (res: { body: unknown }) => (res.body as { data: Made }).data;
const page = (res: { body: unknown }) => res.body as Page;
const amounts = (res: { body: unknown }) => page(res).data.map((t) => t.amount);

describe("POST /api/v1/wallet/deposits", () => {
  it("needs a session and a key, and takes $1–$10,000 in cents", async () => {
    await request(app)
      .post("/api/v1/wallet/deposits")
      .set("Origin", APP_ORIGIN)
      .send({ amount: 2500 })
      .expect(401);
    await send(jar, "post", "/wallet/deposits", { amount: 2500 }).expect(422);
    for (const amount of [99, 1_000_001, 10.5, "2500"]) {
      await deposit(amount).expect(422);
    }
    expect(await Deposit.countDocuments()).toBe(0);
  });

  it("pays on the gateway's page and comes back to the wallet page", async () => {
    unpaid();
    const res = await deposit(2500).expect(201);
    const { deposit: one, paymentUrl } = made(res);
    expect(one).toEqual({ id: one.id, amount: 2500, status: "pending" });
    // The fake gateway's page is the return address itself.
    expect(paymentUrl).toBe(`${APP_ORIGIN}/account/wallet?deposit=${one.id}`);
    expect(await balance()).toBe(0);
  });

  it("is one top-up however often the same key is sent", async () => {
    unpaid();
    const key = randomUUID();
    const [one, two] = await Promise.all([
      deposit(2500, key),
      deposit(2500, key),
    ]);
    expect(made(one)).toEqual(made(two));
    expect(await Deposit.countDocuments()).toBe(1);
  });
});

describe("crediting a top-up", () => {
  it("credits the wallet once, from the webhook and the return page", async () => {
    const publish = vi.spyOn(realtime(), "publish");
    const id = made(await deposit(2500).expect(201)).deposit.id;
    const { intentId } = (await Deposit.findById(id).lean())!;
    await hook("evt_1", intentId!).expect(200);
    await hook("evt_2", intentId!).expect(200);
    const res = await send(jar, "post", `/wallet/deposits/${id}/verify`, {});
    expect(made(res).deposit).toMatchObject({ status: "paid" });
    expect(await balance()).toBe(2500);
    const entries = await LedgerEntry.find().lean();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      kind: "deposit",
      amount: 2500,
      ref: { paymentIntentId: intentId },
    });
    await vi.waitFor(() =>
      expect(publish).toHaveBeenCalledWith(
        `private-user-${userId.toHexString()}`,
        "wallet.updated",
        {},
      ),
    );
    await vi.waitFor(async () =>
      expect(
        await Notification.find({ userId, type: "wallet.topped_up" }).lean(),
      ).toMatchObject([{ category: "payments", params: { amount: 25 } }]),
    );
  });

  it("credits nothing while the gateway isn't paid", async () => {
    unpaid();
    const id = made(await deposit(2500).expect(201)).deposit.id;
    const res = await send(jar, "post", `/wallet/deposits/${id}/verify`, {});
    expect(made(res).deposit).toMatchObject({ status: "pending" });
    expect(await balance()).toBe(0);
  });

  it("lists a failed top-up without moving money, and credits it if paid later", async () => {
    const spy = unpaid();
    const id = made(await deposit(2500).expect(201)).deposit.id;
    const verify = (body: object) =>
      send(jar, "post", `/wallet/deposits/${id}/verify`, body);
    await verify({ failed: false }).expect(422);
    const res = await verify({ failed: true }).expect(200);
    expect(made(res).deposit).toMatchObject({ status: "failed" });

    const list = await send(jar, "get", "/wallet/transactions", {});
    expect(page(list).data).toEqual([
      expect.objectContaining({
        id,
        kind: "deposit",
        amount: 2500,
        status: "failed",
        balance: null,
        order: null,
      }),
    ]);
    expect(page(list).meta).toMatchObject({ total: 1, empty: false });
    const payments = await send(
      jar,
      "get",
      "/wallet/transactions?type=payment",
      {},
    );
    expect(page(payments).meta).toMatchObject({ total: 0, empty: false });
    expect(await balance()).toBe(0);

    // The card went through after all.
    spy.mockRestore();
    const paid = await verify({}).expect(200);
    expect(made(paid).deposit).toMatchObject({ status: "paid" });
    expect(await balance()).toBe(2500);
    const after = await send(jar, "get", "/wallet/transactions", {});
    expect(page(after).data.map((t) => t.status)).toEqual(["done"]);
  });

  it("lists a top-up the gateway still decides on, or canceled, from its webhooks", async () => {
    const id = made(await deposit(2500).expect(201)).deposit.id;
    const { intentId } = (await Deposit.findById(id).lean())!;
    const retrieve = vi.spyOn(payments(), "retrieveIntent");
    const event = (eventId: string, type: string) =>
      request(app)
        .post("/api/v1/webhooks/mockgateway")
        .set("X-API-Key", TEST_ENV.MOCKGATEWAY_WEBHOOK_SECRET!)
        .send({ id: eventId, type, data: { object: { id: intentId } } })
        .expect(200);
    const statuses = async () =>
      page(await send(jar, "get", "/wallet/transactions", {})).data.map(
        (t) => t.status,
      );

    retrieve.mockResolvedValue({
      id: intentId!,
      amount: 2500,
      status: "pending",
    });
    await event("evt_1", "payment_intent.requires_action");
    expect(await statuses()).toEqual(["processing"]);
    // Past an unpaid order's hold time (15 min) it reads as failed.
    await Deposit.collection.updateOne(
      { _id: new Types.ObjectId(id) },
      { $set: { createdAt: new Date(Date.now() - 16 * 60_000) } },
    );
    expect(await statuses()).toEqual(["failed"]);
    retrieve.mockResolvedValue({
      id: intentId!,
      amount: 2500,
      status: "canceled",
    });
    await event("evt_2", "payment_intent.canceled");
    expect(await statuses()).toEqual(["failed"]);
    expect(await balance()).toBe(0);
    // Its page took an answer: the same key gives no page again.
    expect(
      (await deposit(2500, (await Deposit.findById(id).lean())!.key)).body,
    ).toMatchObject({
      data: { deposit: { status: "failed" } },
    });
  });

  it("marks a top-up failed from a declined-card webhook", async () => {
    const id = made(await deposit(2500).expect(201)).deposit.id;
    const { intentId } = (await Deposit.findById(id).lean())!;
    vi.spyOn(payments(), "retrieveIntent").mockResolvedValue({
      id: intentId!,
      amount: 2500,
      status: "requires_payment",
    });
    // Unused yet: nothing to say.
    await send(jar, "post", `/wallet/deposits/${id}/verify`, {}).expect(200);
    expect((await Deposit.findById(id).lean())!.status).toBe("pending");
    await request(app)
      .post("/api/v1/webhooks/mockgateway")
      .set("X-API-Key", TEST_ENV.MOCKGATEWAY_WEBHOOK_SECRET!)
      .send({
        id: "evt_1",
        type: "payment_intent.payment_failed",
        data: { object: { id: intentId } },
      })
      .expect(200);
    expect((await Deposit.findById(id).lean())!.status).toBe("failed");
  });

  it("is only the buyer's own", async () => {
    unpaid();
    const id = made(await deposit(2500).expect(201)).deposit.id;
    await createUser({ email: "other@example.com" });
    jar = await signIn(app, "other@example.com");
    await send(jar, "post", `/wallet/deposits/${id}/verify`, {}).expect(404);
    await send(jar, "post", "/wallet/deposits/nope/verify", {}).expect(422);
  });
});

describe("GET /api/v1/wallet and /wallet/transactions", () => {
  const post = (
    amount: number,
    kind: "deposit" | "order_payment" | "order_refund",
    ref = {},
  ) =>
    inTransaction((session) =>
      postToWallet(session, userId, { amount, kind, ref }),
    );

  it("is empty for a new buyer", async () => {
    const wallet = await send(jar, "get", "/wallet", {}).expect(200);
    expect((wallet.body as { data: unknown }).data).toEqual({
      balance: 0,
      last30Days: { toppedUp: 0, spent: 0, refunded: 0 },
    });
    const list = await send(jar, "get", "/wallet/transactions", {}).expect(200);
    expect(list.body).toEqual({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0, empty: true },
    });
  });

  it("adds up the last 30 days and lists entries newest first, by type", async () => {
    const orderId = new Types.ObjectId();
    await Order.collection.insertOne({
      _id: orderId,
      userId,
      number: "VD-26-000001",
    });
    await post(10_000, "deposit");
    await post(-4_000, "order_payment", { orderId });
    await post(1_500, "order_refund", {
      orderId,
      shipmentId: new Types.ObjectId(),
    });
    // Older than 30 days: not in the sums.
    await post(700, "deposit");
    await LedgerEntry.updateOne(
      { amount: 700 },
      { $set: { at: new Date(Date.now() - 40 * 24 * 3600 * 1000) } },
    );

    const wallet = await send(jar, "get", "/wallet", {}).expect(200);
    expect((wallet.body as { data: unknown }).data).toEqual({
      balance: 8_200,
      last30Days: { toppedUp: 10_000, spent: 4_000, refunded: 1_500 },
    });

    const all = await send(jar, "get", "/wallet/transactions", {}).expect(200);
    expect(amounts(all)).toEqual([1_500, -4_000, 10_000]);
    expect(page(all).data[0]).toMatchObject({
      kind: "order_refund",
      balance: 7_500,
      order: { id: orderId.toHexString(), number: "VD-26-000001" },
      shipment: true,
    });
    const ever = await send(jar, "get", "/wallet/transactions?period=all", {});
    expect(page(ever).meta.total).toBe(4);
    const none = await send(
      jar,
      "get",
      "/wallet/transactions?type=refund&period=30d&page=2",
      {},
    );
    expect(page(none).meta).toMatchObject({ total: 1, empty: false });
    const topUps = await send(
      jar,
      "get",
      "/wallet/transactions?type=deposit&period=all",
      {},
    );
    expect(amounts(topUps)).toEqual([10_000, 700]);
    await send(jar, "get", "/wallet/transactions?type=withdrawal", {}).expect(
      422,
    );
    await send(jar, "get", "/wallet/transactions?page=0", {}).expect(422);
  });

  it("shows nobody else's wallet", async () => {
    await post(5_000, "deposit");
    await createUser({ email: "other@example.com" });
    jar = await signIn(app, "other@example.com");
    const list = await send(jar, "get", "/wallet/transactions", {}).expect(200);
    expect(page(list).data).toEqual([]);
  });
});

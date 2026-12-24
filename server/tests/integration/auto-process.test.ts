import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type {
  AdminSummary,
  AdminWithdrawal,
} from "../../src/modules/admin/admin.types.js";
import { advanceItem } from "../../src/modules/autoprocess/autoprocess.service.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import type { OrderDetail } from "../../src/modules/orders/order.types.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  postEntry,
  postToWallet,
} from "../../src/modules/wallet/ledger.service.js";
import { Withdrawal } from "../../src/modules/wallet/withdrawal.model.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import {
  add,
  app,
  b,
  buyer,
  data,
  orderIn,
  pay,
  send,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let admin: Jar;
let seller: Jar;
let ownerId: mongoose.Types.ObjectId;

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  const owner = await createUser({ email: "seller@example.com" });
  ownerId = owner._id;
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, "seller@example.com");
  await inTransaction((session) =>
    postEntry(session, {
      owner: `store:${String(b.storeId)}`,
      bucket: "available",
      amount: 50_000,
      kind: "admin_adjustment",
      ref: {},
    }),
  );
});

/** A waiting withdrawal of the seller's store, its timer set. */
async function withdrawal() {
  await send(
    seller,
    "post",
    "/seller/withdrawals",
    {
      amount: 1_000,
      holderName: "Alex Morgan",
      iban: "DE89370400440532013000",
    },
    { "Idempotency-Key": randomUUID() },
  ).expect(201);
  await settleAfterResponse();
  return (await Withdrawal.findOne({ storeId: b.storeId }).lean())!;
}
/** Its timer ran out. */
const due = (collection: "withdrawals" | "shipments", id: string) =>
  mongoose.connection
    .collection(collection)
    .updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { autoAt: new Date(Date.now() - 1_000) } },
    );
const settings = (autoProcess: object) =>
  send(admin, "patch", "/admin/settings", { autoProcess }).expect(200);

describe("auto-process", () => {
  it("times a new waiting item and shows it to admins only", async () => {
    const before = Date.now();
    const w = await withdrawal();
    expect(w.autoAt!.getTime()).toBeGreaterThanOrEqual(before + 9_000);
    const res = await send(admin, "get", "/admin/withdrawals", {}).expect(200);
    const [row] = (res.body as { data: AdminWithdrawal[] }).data;
    expect(row!.autoAt).toBe(w.autoAt!.toISOString());
    const summary = await send(admin, "get", "/admin/summary", {}).expect(200);
    expect(
      (summary.body as { data: AdminSummary }).data.waiting.withdrawals.next,
    ).toBe(w.autoAt!.toISOString());
    // The seller's own list never says when.
    const mine = await send(seller, "get", "/seller/withdrawals", {});
    expect(JSON.stringify(mine.body)).not.toContain("autoAt");
  });

  it("approves once its time comes, as an admin would, and tells the store", async () => {
    const w = await withdrawal();
    const id = w._id.toHexString();
    // Too early: nothing.
    await advanceItem("withdrawal", id, "pending");
    expect((await Withdrawal.findById(id).lean())!.status).toBe("pending");
    await due("withdrawals", id);
    await advanceItem("withdrawal", id, "pending");
    await settleAfterResponse();
    const done = (await Withdrawal.findById(id).lean())!;
    expect(done).toMatchObject({ status: "approved", decidedBy: "auto" });
    expect(
      await Notification.exists({
        userId: ownerId,
        type: "withdrawal.approved",
      }),
    ).toBeTruthy();
    // The same job again does nothing.
    await advanceItem("withdrawal", id, "pending");
    expect(
      await Notification.countDocuments({ type: "withdrawal.approved" }),
    ).toBe(1);
  });

  it("does nothing once an admin acted first", async () => {
    const w = await withdrawal();
    const id = w._id.toHexString();
    await send(admin, "post", `/admin/withdrawals/${id}/reject`, {
      reason: "Wrong bank details",
    }).expect(204);
    await due("withdrawals", id);
    await advanceItem("withdrawal", id, "pending");
    expect((await Withdrawal.findById(id).lean())!.status).toBe("rejected");
  });

  it("off clears every timer and on sets them again from now", async () => {
    const w = await withdrawal();
    const id = w._id.toHexString();
    await settings({ enabled: false });
    expect((await Withdrawal.findById(id).lean())!.autoAt).toBeUndefined();
    await advanceItem("withdrawal", id, "pending");
    expect((await Withdrawal.findById(id).lean())!.status).toBe("pending");

    const before = Date.now();
    await settings({ enabled: true, intervalSec: 30 });
    const again = (await Withdrawal.findById(id).lean())!.autoAt!;
    expect(again.getTime()).toBeGreaterThanOrEqual(before + 29_000);
    // The old 10 s job comes first: too early for the new timer.
    await advanceItem("withdrawal", id, "pending");
    expect((await Withdrawal.findById(id).lean())!.status).toBe("pending");
  });

  it("walks a paid shipment to delivered and tells the store", async () => {
    const me = await buyer();
    await inTransaction((session) =>
      postToWallet(session, me.user._id, {
        amount: 10_000_000,
        kind: "deposit",
        ref: {},
      }),
    );
    const cart = await add(me.jar, b);
    const { id: orderId } = orderIn(
      await pay(me, cart, { paymentMethod: "wallet" }).expect(201),
    );
    await settleAfterResponse();
    const res = await send(me.jar, "get", `/orders/${orderId}`, {});
    const sid = (res.body as { data: { order: OrderDetail } }).data.order
      .shipments[0]!.id;
    for (const status of ["paid", "checking", "sending"]) {
      const s = (await Shipment.findById(sid).lean())!;
      expect(s.status).toBe(status);
      expect(s.autoAt).toBeInstanceOf(Date);
      await due("shipments", sid);
      await advanceItem("shipment", sid, status);
      await settleAfterResponse();
    }
    const s = (await Shipment.findById(sid).lean())!;
    expect(s.status).toBe("delivered");
    expect(s.autoAt).toBeUndefined();
    expect(s.tracking!.number).toMatch(/^VX\d{10}$/);
    expect(
      await Notification.exists({ userId: ownerId, type: "shipment.released" }),
    ).toBeTruthy();
  });

  it("the sweep moves on what its job never reached", async () => {
    const w = await withdrawal();
    await Withdrawal.updateOne(
      { _id: w._id },
      { $set: { autoAt: new Date(Date.now() - 60_000) } },
    );
    const res = await send(admin, "post", "/admin/jobs/sweep", {}).expect(200);
    expect((res.body as { data: { moved: number } }).data.moved).toBe(1);
    expect((await Withdrawal.findById(w._id).lean())!.status).toBe("approved");
    await send(seller, "post", "/admin/jobs/sweep", {}).expect(403);
  });

  it("refuses job calls QStash didn't sign", async () => {
    const res = await request(app).post("/api/v1/internal/jobs/advance").send({
      kind: "withdrawal",
      id: randomUUID(),
      expectedStatus: "pending",
    });
    expect(res.status).toBe(401);
  });
});

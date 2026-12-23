import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import type {
  SellerEarnings,
  SellerLedgerEntry,
  SellerWithdrawal,
} from "../../src/modules/seller/seller.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { Account } from "../../src/modules/wallet/account.model.js";
import { LedgerEntry } from "../../src/modules/wallet/ledger-entry.model.js";
import {
  postEntry,
  postToWallet,
} from "../../src/modules/wallet/ledger.service.js";
import { Withdrawal } from "../../src/modules/wallet/withdrawal.model.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import {
  a,
  add,
  app,
  b,
  buyer,
  data,
  pay,
  send,
  type Buyer,
} from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let me: Buyer;
let seller: Jar;
const SELLER = "seller@example.com";
const OWNER = () => `store:${String(b.storeId)}` as const;
const BANK = { holderName: "Alex Morgan", iban: "de89 3704 0044 0532 0130 00" };

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  me = await buyer();
  const owner = await createUser({ email: SELLER });
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, SELLER);
  // A store with no money moves yet; the demo store has some.
  const account = await Account.findOneAndDelete({ owner: OWNER() }).lean();
  if (account) await LedgerEntry.deleteMany({ accountId: account._id });
  await Shipment.deleteMany({ storeId: b.storeId });
});

/** Puts `amount` cents in the store's available balance. */
const credit = (amount: number) =>
  inTransaction((session) =>
    postEntry(session, {
      owner: OWNER(),
      bucket: "available",
      amount,
      kind: "admin_adjustment",
      ref: {},
    }),
  );

const withdraw = (body: object, key = randomUUID()) =>
  send(seller, "post", "/seller/withdrawals", body, { "Idempotency-Key": key });

const earnings = async () =>
  (
    (await send(seller, "get", "/seller/earnings", {}).expect(200)).body as {
      data: SellerEarnings;
    }
  ).data;

const store = () => Account.findOne({ owner: OWNER() }).lean();
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;

describe("GET /api/v1/seller/earnings", () => {
  it("reads zeros for a new store", async () => {
    expect(await earnings()).toEqual({
      available: 0,
      pending: 0,
      lifetimeNet: 0,
      commissionPaid: 0,
      commissionRate: 0.05,
      bank: null,
    });
  });

  it("counts a sale pending, then released with its commission", async () => {
    await inTransaction((session) =>
      postToWallet(session, me.user._id, {
        amount: 10_000_000,
        kind: "deposit",
        ref: {},
      }),
    );
    await add(me.jar, a);
    const cart = await add(me.jar, b);
    await pay(me, cart, { paymentMethod: "wallet" }).expect(201);
    await settleAfterResponse();
    const s = (await Shipment.findOne({ storeId: b.storeId }).lean())!;

    expect(await earnings()).toMatchObject({
      available: 0,
      pending: s.sellerNet,
      lifetimeNet: s.sellerNet,
      commissionPaid: 0,
    });
    const id = String(s._id);
    for (const status of ["checking", "sending", "delivered"]) {
      await send(seller, "post", `/seller/shipments/${id}/status`, {
        status,
        ...(status === "sending" && { trackingNumber: "VD 123456" }),
      }).expect(200);
    }
    expect(await earnings()).toMatchObject({
      available: s.sellerNet,
      pending: 0,
      lifetimeNet: s.sellerNet,
      commissionPaid: s.commission,
    });

    const ledger = await send(seller, "get", "/seller/earnings/ledger", {});
    const rows = (ledger.body as { data: SellerLedgerEntry[] }).data;
    expect(rows.map((r) => [r.kind, r.bucket, r.amount])).toEqual([
      ["sale_released", "available", s.sellerNet],
      ["sale_released", "pending", -s.sellerNet],
      ["sale_pending", "pending", s.sellerNet],
    ]);
    expect(rows[0]!.order?.number).toMatch(/^VD-/);
    const pending = await send(
      seller,
      "get",
      "/seller/earnings/ledger?bucket=pending",
      {},
    );
    expect(
      (pending.body as { meta: { total: number; empty: boolean } }).meta,
    ).toMatchObject({ total: 2, empty: false });
  });

  it("is only for sellers", async () => {
    await send(me.jar, "get", "/seller/earnings", {}).expect(403);
    await send(me.jar, "get", "/seller/withdrawals", {}).expect(403);
  });
});

describe("POST /api/v1/seller/withdrawals", () => {
  it("reserves the amount at once and waits for an admin", async () => {
    await credit(5000);
    const res = await withdraw({ amount: 2000, ...BANK }).expect(201);
    const made = (res.body as { data: SellerWithdrawal }).data;
    expect(made).toMatchObject({
      amount: 2000,
      ibanLast4: "3000",
      status: "pending",
      reason: null,
    });
    expect((await store())!.available).toBe(3000);
    const entry = (await LedgerEntry.findOne({ kind: "withdrawal" }).lean())!;
    expect(entry).toMatchObject({ amount: -2000, balanceAfter: 3000 });
    expect(String(entry.ref.withdrawalId)).toBe(made.id);

    // The bank is remembered, kept without spaces.
    expect((await earnings()).bank).toEqual({
      holderName: "Alex Morgan",
      iban: "DE89370400440532013000",
    });
    const list = await send(seller, "get", "/seller/withdrawals", {});
    expect((list.body as { data: SellerWithdrawal[] }).data).toEqual([made]);
    const ledger = await send(seller, "get", "/seller/earnings/ledger", {});
    expect(
      (ledger.body as { data: SellerLedgerEntry[] }).data[0],
    ).toMatchObject({ kind: "withdrawal", ibanLast4: "3000" });
  });

  it("is the same withdrawal for the same key, even sent twice at once", async () => {
    await credit(5000);
    const key = randomUUID();
    const [one, two] = await Promise.all([
      withdraw({ amount: 2000, ...BANK }, key),
      withdraw({ amount: 2000, ...BANK }, key),
    ]);
    expect(one.status).toBe(201);
    expect(two.status).toBe(201);
    expect(await Withdrawal.countDocuments()).toBe(1);
    expect((await store())!.available).toBe(3000);
  });

  it("never takes more than is available", async () => {
    await credit(1500);
    const res = await withdraw({ amount: 2000, ...BANK }).expect(409);
    expect(errorCode(res)).toBe("INSUFFICIENT_FUNDS");
    expect(await Withdrawal.countDocuments()).toBe(0);
    // Two at once: only one fits.
    const both = await Promise.all([
      withdraw({ amount: 1000, ...BANK }),
      withdraw({ amount: 1000, ...BANK }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await store())!.available).toBe(500);
  });

  it("checks the amount, the bank and the key", async () => {
    await credit(5000);
    await withdraw({ amount: 999, ...BANK }).expect(422);
    await withdraw({ amount: 1000, ...BANK, iban: "12345" }).expect(422);
    await withdraw({ amount: 1000, ...BANK, holderName: "A" }).expect(422);
    await withdraw({ amount: 1000, ...BANK, extra: 1 }).expect(422);
    await send(seller, "post", "/seller/withdrawals", {
      amount: 1000,
      ...BANK,
    }).expect(422);
    await send(
      me.jar,
      "post",
      "/seller/withdrawals",
      { amount: 1000, ...BANK },
      {
        "Idempotency-Key": randomUUID(),
      },
    ).expect(403);
  });
});

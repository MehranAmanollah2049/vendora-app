import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import { inTransaction } from "../../src/lib/after-commit.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type {
  AdminAccount,
  AdminAuditEntry,
  AdminLedgerEntry,
  AdminWithdrawal,
  FinanceSummary,
} from "../../src/modules/admin/admin.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import {
  Account,
  type AccountOwner,
} from "../../src/modules/wallet/account.model.js";
import { LedgerEntry } from "../../src/modules/wallet/ledger-entry.model.js";
import { postEntry } from "../../src/modules/wallet/ledger.service.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import { app, b, buyer, data, send } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let admin: Jar;
let seller: Jar;
const OWNER = `store:${String(b.storeId)}` as const;
const BANK = { holderName: "Alex Morgan", iban: "DE89370400440532013000" };

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  const owner = await createUser({ email: "seller@example.com" });
  await User.updateOne({ _id: owner._id }, { storeId: b.storeId });
  await Store.updateOne({ _id: b.storeId }, { ownerId: owner._id });
  seller = await signIn(app, "seller@example.com");
  // A store with only the money below; the demo store has some.
  const old = await Account.findOneAndDelete({ owner: OWNER }).lean();
  if (old) await LedgerEntry.deleteMany({ accountId: old._id });
  await inTransaction((session) =>
    postEntry(session, {
      owner: OWNER,
      bucket: "available",
      amount: 50_000,
      kind: "admin_adjustment",
      ref: {},
    }),
  );
});

const available = async (owner: AccountOwner) =>
  (await Account.findOne({ owner }).lean())?.available ?? 0;
/** Every account equals the sum of its entries (PRD §3.12). */
async function ledgerBalances() {
  const sums = await LedgerEntry.aggregate<{
    _id: { a: mongoose.Types.ObjectId; b: string };
    total: number;
  }>([
    {
      $group: {
        _id: { a: "$accountId", b: "$bucket" },
        total: { $sum: "$amount" },
      },
    },
  ]);
  for (const s of sums) {
    const account = (await Account.findById(s._id.a).lean())!;
    expect(account[s._id.b as "available" | "pending"]).toBe(s.total);
  }
}
const withdraw = (amount: number) =>
  send(
    seller,
    "post",
    "/seller/withdrawals",
    { amount, ...BANK },
    { "Idempotency-Key": randomUUID() },
  ).expect(201);
const queue = async (query = "") =>
  (
    (await send(admin, "get", `/admin/withdrawals${query}`, {}).expect(200))
      .body as { data: AdminWithdrawal[] }
  ).data;
const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;

describe("admin finance", () => {
  it("is for admins only", async () => {
    const someone = await buyer();
    for (const path of [
      "/admin/finance/summary",
      "/admin/finance/ledger",
      "/admin/withdrawals",
    ]) {
      await send(someone.jar, "get", path, {}).expect(403);
    }
    await send(seller, "post", "/admin/adjustments", {
      owner: OWNER,
      amount: 100,
      note: "Just because",
    }).expect(403);
  });

  it("approves a seller's withdrawal: the store sees it, the ledger balances", async () => {
    await withdraw(20_000);
    expect(await available(OWNER)).toBe(30_000);
    const [w] = await queue("?status=pending");
    expect(w).toMatchObject({
      amount: 20_000,
      status: "pending",
      ibanLast4: "3000",
      holderName: BANK.holderName,
      store: { id: String(b.storeId) },
      owner: "Test Person",
    });
    await send(admin, "post", `/admin/withdrawals/${w!.id}/approve`, {}).expect(
      204,
    );
    // Nothing comes back: it was paid out.
    expect(await available(OWNER)).toBe(30_000);
    const mine = await send(seller, "get", "/seller/withdrawals", {}).expect(
      200,
    );
    expect((mine.body as { data: { status: string }[] }).data[0]!.status).toBe(
      "approved",
    );
    const again = await send(
      admin,
      "post",
      `/admin/withdrawals/${w!.id}/approve`,
      {},
    );
    expect(again.status).toBe(409);
    await ledgerBalances();
  });

  it("rejecting returns the amount, and Undo takes it again", async () => {
    await withdraw(20_000);
    const [w] = await queue();
    await send(admin, "post", `/admin/withdrawals/${w!.id}/reject`, {
      reason: "The IBAN doesn't match the holder's name.",
    }).expect(204);
    expect(await available(OWNER)).toBe(50_000);
    expect((await queue())[0]).toMatchObject({
      status: "rejected",
      reason: "The IBAN doesn't match the holder's name.",
    });
    await send(admin, "post", `/admin/withdrawals/${w!.id}/reopen`, {}).expect(
      204,
    );
    expect(await available(OWNER)).toBe(30_000);
    expect((await queue())[0]!.status).toBe("pending");
    await send(admin, "post", `/admin/withdrawals/${w!.id}/reject`, {
      reason: "short",
    }).expect(422);
    await ledgerBalances();
  });

  it("adjusts a wallet or a store with a note, never below zero", async () => {
    const person = await buyer("adjusted@example.com");
    const wallet: AccountOwner = `user:${String(person.user._id)}`;
    await send(admin, "post", "/admin/adjustments", {
      owner: wallet,
      amount: 1575,
      note: "Refund for a late delivery",
    }).expect(201);
    expect(await available(wallet)).toBe(1575);
    const debit = await send(admin, "post", "/admin/adjustments", {
      owner: OWNER,
      amount: -60_000,
      note: "Take it all back",
    });
    expect(debit.status).toBe(409);
    expect(errorCode(debit)).toBe("INSUFFICIENT_FUNDS");
    await send(admin, "post", "/admin/adjustments", {
      owner: OWNER,
      amount: 0,
      note: "Nothing",
    }).expect(422);
    await send(admin, "post", "/admin/adjustments", {
      owner: `user:${"0".repeat(24)}`,
      amount: 100,
      note: "Nobody here",
    }).expect(404);

    const res = await send(
      admin,
      "get",
      "/admin/finance/ledger?account=wallet",
      {},
    );
    const rows = (res.body as { data: AdminLedgerEntry[] }).data;
    expect(rows[0]).toMatchObject({
      kind: "admin_adjustment",
      amount: 1575,
      note: "Refund for a late delivery",
      account: { type: "wallet" },
    });
    expect(rows.every((r) => r.account.type === "wallet")).toBe(true);

    const accounts = await send(admin, "get", "/admin/finance/accounts", {});
    const list = (accounts.body as { data: AdminAccount[] }).data;
    expect(list.find((x) => x.owner === OWNER)?.available).toBe(50_000);
    await ledgerBalances();

    // The audit log has it, with who did it.
    await settleAfterResponse();
    const log = await send(admin, "get", "/admin/audit-log?q=adjustments", {});
    const entries = (log.body as { data: AdminAuditEntry[] }).data;
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "adjustments.create",
      changes: [
        { field: "owner", to: wallet },
        { field: "amount", to: 1575 },
        { field: "note", to: "Refund for a late delivery" },
      ],
    });
  });

  it("sums GMV, revenue, seller balances and deposits", async () => {
    const res = await send(admin, "get", "/admin/finance/summary?days=7", {});
    const summary = (res.body as { data: FinanceSummary }).data;
    expect(summary.days).toBe(7);
    expect(summary.chart).toHaveLength(7);
    const stores = await Account.find({ owner: /^store:/ }).lean();
    expect(summary.kpis.sellerBalances.available).toBe(
      stores.reduce((sum, a) => sum + a.available, 0),
    );
    expect(typeof summary.kpis.deposits).toBe("number");
    await send(admin, "get", "/admin/finance/summary?days=9", {}).expect(422);
  });
});

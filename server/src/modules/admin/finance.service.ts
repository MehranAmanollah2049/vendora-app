// Finance (PRD §4.25, §12.8): the summary, the ledger explorer, the
// withdrawals queue and balance adjustments. Auto-process (11A) decides
// withdrawals through the same functions, with `by: "auto"`.
import { trusted, Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { scheduleAuto, waitingAt } from "../autoprocess/auto-schedule.js";
import { notify } from "../notifications/notification.service.js";
import { Order } from "../orders/order.model.js";
import { storeChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Account, type AccountOwner } from "../wallet/account.model.js";
import { LedgerEntry } from "../wallet/ledger-entry.model.js";
import { postEntry, postToWallet } from "../wallet/ledger.service.js";
import {
  Withdrawal,
  type WithdrawalFields,
} from "../wallet/withdrawal.model.js";
import type {
  AdjustmentInput,
  FinanceLedgerQuery,
  WithdrawalsQuery,
} from "./admin.schemas.js";
import type {
  AdminAccount,
  AdminLedgerEntry,
  AdminWithdrawal,
  FinanceSummary,
} from "./admin.types.js";
import { adminDashboard } from "./dashboard.service.js";

export const FINANCE_PER_PAGE = 20;

const PREFIX = { wallet: "user:", store: "store:" } as const;

/** The dashboard's numbers, plus what sellers hold and what buyers put in
 * their wallets over the same days. */
export async function financeSummary(days: 7 | 30): Promise<FinanceSummary> {
  const dash = await adminDashboard(days);
  const from = new Date(Date.parse(dash.chart[0]!.date));
  const [balances, deposits] = await Promise.all([
    Account.aggregate<{ available: number; pending: number }>([
      { $match: { owner: trusted({ $regex: "^store:" }) } },
      {
        $group: {
          _id: null,
          available: { $sum: "$available" },
          pending: { $sum: "$pending" },
        },
      },
    ]),
    LedgerEntry.aggregate<{ total: number }>([
      { $match: { kind: "deposit", at: trusted({ $gte: from }) } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
  ]);
  return {
    days,
    commissionRate: dash.commissionRate,
    kpis: {
      gmv: dash.kpis.gmv,
      orders: dash.kpis.orders,
      revenue: dash.kpis.revenue,
      commissions: dash.kpis.commissions,
      sellerBalances: {
        available: balances[0]?.available ?? 0,
        pending: balances[0]?.pending ?? 0,
      },
      deposits: deposits[0]?.total ?? 0,
    },
    chart: dash.chart,
    topStores: dash.topStores,
  };
}

/** Names the owners of some accounts: a person's wallet, a store, or us. */
async function ownersOf(owners: AccountOwner[]) {
  const ids = (prefix: string) =>
    owners.flatMap((o) =>
      o.startsWith(prefix) ? [new Types.ObjectId(o.slice(prefix.length))] : [],
    );
  const [users, stores] = await Promise.all([
    User.find({ _id: trusted({ $in: ids(PREFIX.wallet) }) })
      .select("name avatarUrl")
      .lean(),
    Store.find({ _id: trusted({ $in: ids(PREFIX.store) }) })
      .select("name slug logo isPlatform")
      .lean(),
  ]);
  return (owner: AccountOwner): AdminLedgerEntry["account"] => {
    if (owner === "platform") return { type: "platform", id: null, name: "" };
    const [type, id] = owner.split(":") as ["user" | "store", string];
    if (type === "user") {
      const u = users.find((x) => String(x._id) === id);
      return {
        type: "wallet",
        id,
        name: u?.name ?? "",
        avatarUrl: u?.avatarUrl ?? null,
      };
    }
    const s = stores.find((x) => String(x._id) === id);
    return {
      type: "store",
      id,
      name: s?.name ?? "",
      slug: s?.slug ?? "",
      logo: s?.logo ?? null,
      isPlatform: s?.isPlatform ?? false,
    };
  };
}

/** Every ledger entry, newest first, of one kind of account or all.
 * Read-only: fixes are new entries (adjustments), never edits. */
export async function listFinanceLedger({
  account,
  page,
}: FinanceLedgerQuery): Promise<{
  data: AdminLedgerEntry[];
  total: number;
  empty: boolean;
}> {
  // shortcut: the matching account ids in memory; a ledger `owner` field
  // would serve millions of accounts.
  const accounts = account
    ? await Account.find({
        owner:
          account === "platform"
            ? "platform"
            : trusted({ $regex: `^${PREFIX[account]}` }),
      })
        .select("_id")
        .lean()
    : null;
  const filter = accounts
    ? { accountId: trusted({ $in: accounts.map((a) => a._id) }) }
    : {};
  const [rows, total] = await Promise.all([
    LedgerEntry.find(filter)
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * FINANCE_PER_PAGE)
      .limit(FINANCE_PER_PAGE)
      .lean(),
    LedgerEntry.countDocuments(filter),
  ]);
  const [owners, orders, any] = await Promise.all([
    Account.find({ _id: trusted({ $in: rows.map((r) => r.accountId) }) })
      .select("owner")
      .lean(),
    Order.find({
      _id: trusted({ $in: rows.flatMap((r) => r.ref.orderId ?? []) }),
    })
      .select("number")
      .lean(),
    total > 0 || LedgerEntry.exists({}),
  ]);
  const ownerOf = new Map(owners.map((a) => [String(a._id), a.owner]));
  const name = await ownersOf(owners.map((a) => a.owner));
  const numberOf = new Map(orders.map((o) => [String(o._id), o.number]));
  return {
    data: rows.map((r) => {
      const orderId = r.ref.orderId && String(r.ref.orderId);
      return {
        id: r._id.toHexString(),
        at: r.at.toISOString(),
        account: name(ownerOf.get(String(r.accountId)) ?? "platform"),
        kind: r.kind,
        bucket: r.bucket,
        amount: r.amount,
        order: orderId
          ? { id: orderId, number: numberOf.get(orderId) ?? "" }
          : null,
        note: r.note ?? null,
      };
    }),
    total,
    empty: !any,
  };
}

/** Withdrawals, the waiting ones first (oldest first), then the decided
 * ones newest first. */
export async function listAdminWithdrawals({
  status,
  page,
}: WithdrawalsQuery): Promise<{
  data: AdminWithdrawal[];
  total: number;
}> {
  const filter = status ? { status } : {};
  const [rows, total] = await Promise.all([
    Withdrawal.aggregate<WithdrawalFields>([
      { $match: filter },
      {
        $addFields: {
          waits: { $cond: [{ $eq: ["$status", "pending"] }, 0, 1] },
          // Waiting: the oldest first; decided: the newest first.
          when: {
            $cond: [
              { $eq: ["$status", "pending"] },
              { $toLong: "$createdAt" },
              { $multiply: [-1, { $toLong: "$updatedAt" }] },
            ],
          },
        },
      },
      { $sort: { waits: 1, when: 1, _id: 1 } },
      { $skip: (page - 1) * FINANCE_PER_PAGE },
      { $limit: FINANCE_PER_PAGE },
    ]),
    Withdrawal.countDocuments(filter),
  ]);
  const stores = await Store.find({
    _id: trusted({ $in: rows.map((w) => w.storeId) }),
  })
    .select("name slug logo isPlatform ownerId")
    .lean();
  const owners = await User.find({
    _id: trusted({ $in: stores.flatMap((s) => s.ownerId ?? []) }),
  })
    .select("name")
    .lean();
  return {
    data: rows.map((w) => {
      const s = stores.find((x) => x._id.equals(w.storeId));
      return {
        id: w._id.toHexString(),
        store: {
          id: w.storeId.toHexString(),
          name: s?.name ?? "",
          slug: s?.slug ?? "",
          logo: s?.logo ?? null,
          isPlatform: s?.isPlatform ?? false,
        },
        owner:
          owners.find((u) => s?.ownerId && u._id.equals(s.ownerId))?.name ??
          null,
        amount: w.amount,
        holderName: w.bank.holderName,
        ibanLast4: w.bank.iban.slice(-4),
        status: w.status,
        reason: w.reason ?? null,
        createdAt: w.createdAt.toISOString(),
        autoAt: waitingAt(w),
        decidedAt: w.status === "pending" ? null : w.updatedAt.toISOString(),
      };
    }),
    total,
  };
}

const notPending = () =>
  new ConflictError("CONFLICT", "This withdrawal was already decided");

async function withdrawalOf(id: string) {
  const w = await Withdrawal.findById(id).lean();
  if (!w) throw new NotFoundError("Withdrawal not found");
  return w;
}

const tellStore = (
  session: Parameters<typeof afterCommit>[0],
  w: WithdrawalFields,
  status: WithdrawalFields["status"],
) =>
  afterCommit(session, "withdrawal event", async () => {
    await realtime().publish(storeChannel(w.storeId), "withdrawal.updated", {
      id: w._id.toHexString(),
      status,
    });
    if (status === "pending") return;
    const store = await Store.findById(w.storeId).select("ownerId").lean();
    if (!store?.ownerId) return;
    await notify(store.ownerId, {
      category: "seller",
      type: `withdrawal.${status}`,
      params: {},
      link: "/seller/earnings",
    });
  });

/** Approve: the reserved amount is paid out (simulated, nothing moves). */
export async function approveWithdrawal(
  id: string,
  by: Types.ObjectId | "auto",
): Promise<void> {
  const w = await withdrawalOf(id);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Withdrawal.updateOne(
      { _id: w._id, status: "pending" },
      { $set: { status: "approved", decidedBy: by }, $unset: { autoAt: 1 } },
      { session },
    );
    if (!modifiedCount) throw notPending();
    tellStore(session, w, "approved");
  });
}

/** Reject: the amount goes back to the store's available balance. */
export async function rejectWithdrawal(
  id: string,
  reason: string,
  by: Types.ObjectId | "auto",
): Promise<void> {
  const w = await withdrawalOf(id);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Withdrawal.updateOne(
      { _id: w._id, status: "pending" },
      {
        $set: { status: "rejected", decidedBy: by, reason },
        $unset: { autoAt: 1 },
      },
      { session },
    );
    if (!modifiedCount) throw notPending();
    await postEntry(session, {
      owner: `store:${w.storeId.toHexString()}`,
      bucket: "available",
      amount: w.amount,
      kind: "withdrawal_reversed",
      ref: { withdrawalId: w._id },
    });
    tellStore(session, w, "rejected");
  });
}

/** Undo of a decision: it waits again, and a rejected one takes its amount
 * out of the store's balance again (`409 INSUFFICIENT_FUNDS` if spent). */
export async function reopenWithdrawal(id: string): Promise<void> {
  const w = await withdrawalOf(id);
  if (w.status === "pending") throw new ConflictError("CONFLICT", "It waits");
  await inTransaction(async (session) => {
    const { modifiedCount } = await Withdrawal.updateOne(
      { _id: w._id, status: w.status },
      {
        $set: { status: "pending" },
        $unset: { decidedBy: 1, reason: 1 },
      },
      { session },
    );
    if (!modifiedCount) throw notPending();
    if (w.status === "rejected") {
      await postEntry(session, {
        owner: `store:${w.storeId.toHexString()}`,
        bucket: "available",
        amount: -w.amount,
        kind: "withdrawal",
        ref: { withdrawalId: w._id },
      });
    }
    tellStore(session, w, "pending");
  });
  await scheduleAuto("withdrawal", w._id);
}

/** An admin credits or debits a wallet or a store's available balance, with
 * a note (PRD §4.25). A debit never takes it below zero. */
export async function adjustBalance({
  owner,
  amount,
  note,
}: AdjustmentInput): Promise<void> {
  const [type, id] = owner.split(":") as ["user" | "store", string];
  const _id = new Types.ObjectId(id);
  const exists =
    type === "user"
      ? await User.exists({ _id })
      : await Store.exists({ _id, isPlatform: false });
  if (!exists) throw new NotFoundError("Account not found");
  await inTransaction(async (session) => {
    const entry = { amount, kind: "admin_adjustment", ref: {}, note } as const;
    if (type === "user") return postToWallet(session, _id, entry);
    await postEntry(session, {
      owner: owner as AccountOwner,
      bucket: "available",
      ...entry,
    });
    afterCommit(session, "earnings event", () =>
      realtime().publish(storeChannel(_id), "withdrawal.updated", {}),
    );
  });
}

/** The accounts an adjustment can go to: every person's wallet and every
 * seller store, with what they hold.
 * shortcut: all of them at once (the demo has dozens); search on the server
 * once there are thousands. */
export async function listAdjustableAccounts(): Promise<AdminAccount[]> {
  const [users, stores, accounts] = await Promise.all([
    User.find({ status: "active" })
      .select("name email avatarUrl")
      .sort({ name: 1 })
      .lean(),
    Store.find({ isPlatform: false })
      .select("name slug logo isPlatform")
      .sort({ name: 1 })
      .lean(),
    Account.find({ owner: trusted({ $ne: "platform" }) })
      .select("owner available")
      .lean(),
  ]);
  const held = new Map(accounts.map((a) => [a.owner, a.available]));
  return [
    ...stores.map((s) => {
      const owner = `store:${s._id.toHexString()}` as const;
      return {
        owner,
        type: "store" as const,
        name: s.name,
        sub: null,
        image: s.logo ?? null,
        available: held.get(owner) ?? 0,
      };
    }),
    ...users.map((u) => {
      const owner = `user:${u._id.toHexString()}` as const;
      return {
        owner,
        type: "wallet" as const,
        name: u.name,
        sub: u.email,
        image: u.avatarUrl ?? null,
        available: held.get(owner) ?? 0,
      };
    }),
  ];
}

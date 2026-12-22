import { trusted, type Types } from "mongoose";

import { Order } from "../orders/order.model.js";
import { readSettings } from "../settings/settings.service.js";
import { Account } from "./account.model.js";
import { Deposit } from "./deposit.model.js";
import { LedgerEntry, type LedgerEntryFields } from "./ledger-entry.model.js";
import { walletOf } from "./ledger.service.js";
import type { TransactionsQuery } from "./wallet.schemas.js";
import type { Transaction, Wallet } from "./wallet.types.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Top-ups listed though they moved no money. */
const UNMOVED: ("failed" | "processing")[] = ["failed", "processing"];
export const TRANSACTIONS_PER_PAGE = 20;

const KINDS_OF = {
  deposit: ["deposit"],
  payment: ["order_payment"],
  refund: ["order_refund"],
} as const satisfies Record<string, LedgerEntryFields["kind"][]>;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

/** The balance and what moved it in the last 30 days (PRD §12.6). */
export async function getWallet(userId: Types.ObjectId): Promise<Wallet> {
  const account = await Account.findOne({ owner: walletOf(userId) }).lean();
  const last30Days = { toppedUp: 0, spent: 0, refunded: 0 };
  if (!account) return { balance: 0, last30Days };
  const sums = await LedgerEntry.aggregate<{
    _id: LedgerEntryFields["kind"];
    total: number;
  }>([
    {
      $match: {
        accountId: account._id,
        bucket: "available",
        at: { $gte: daysAgo(30) },
      },
    },
    { $group: { _id: "$kind", total: { $sum: "$amount" } } },
  ]);
  for (const { _id, total } of sums) {
    if (_id === "deposit") last30Days.toppedUp = total;
    if (_id === "order_payment") last30Days.spent = -total;
    if (_id === "order_refund") last30Days.refunded = total;
  }
  return { balance: account.available, last30Days };
}

/** The wallet's entries and failed top-ups, newest first, with the balance
 * each entry left. */
export async function listTransactions(
  userId: Types.ObjectId,
  { type, period, page }: TransactionsQuery,
): Promise<{ data: Transaction[]; total: number; empty: boolean }> {
  const account = await Account.findOne({ owner: walletOf(userId) })
    .select("_id")
    .lean();
  const since = period === "all" ? null : daysAgo(period === "30d" ? 30 : 90);
  const entryFilter = account && {
    accountId: account._id,
    bucket: "available" as const,
    ...(type !== "all" && { kind: trusted({ $in: KINDS_OF[type] }) }),
    ...(since && { at: trusted({ $gte: since }) }),
  };
  // Rows too, though no money moved: so the buyer sees the try.
  const failedFilter = (type === "all" || type === "deposit") && {
    userId,
    status: trusted({ $in: UNMOVED }),
    ...(since && { createdAt: trusted({ $gte: since }) }),
  };
  // shortcut: reads the first `page` pages of both and merges them in memory, fine for one buyer's wallet; page in the database (one collection or $unionWith) if wallets reach thousands of rows.
  const end = page * TRANSACTIONS_PER_PAGE;
  const [entries, entryCount, failed, failedCount, settings] =
    await Promise.all([
      entryFilter
        ? LedgerEntry.find(entryFilter)
            .sort({ at: -1, _id: -1 })
            .limit(end)
            .lean()
        : [],
      entryFilter ? LedgerEntry.countDocuments(entryFilter) : 0,
      failedFilter
        ? Deposit.find(failedFilter).sort({ createdAt: -1 }).limit(end).lean()
        : [],
      failedFilter ? Deposit.countDocuments(failedFilter) : 0,
      readSettings(),
    ]);
  // MockGateway never moves a processing payment on, so after an unpaid
  // order's hold time it reads as failed; a late success still credits it.
  const expired = new Date(Date.now() - settings.paymentTimeoutMin * 60_000);
  const rows: (Omit<Transaction, "order"> & { orderId?: string })[] = [
    ...entries.map(({ _id, kind, amount, balanceAfter, at, ref }) => ({
      id: _id.toHexString(),
      kind,
      amount,
      status: "done" as const,
      balance: balanceAfter,
      at,
      orderId: ref.orderId?.toHexString(),
      shipment: !!ref.shipmentId,
    })),
    ...failed.map(({ _id, amount, status, createdAt }) => ({
      id: _id.toHexString(),
      kind: "deposit" as const,
      amount,
      status:
        status === "processing" && createdAt > expired
          ? ("processing" as const)
          : ("failed" as const),
      balance: null,
      at: createdAt,
      shipment: false,
    })),
  ]
    .sort((x, y) => y.at.getTime() - x.at.getTime())
    .slice(end - TRANSACTIONS_PER_PAGE, end);

  const orders = await Order.find({
    _id: trusted({ $in: rows.flatMap((r) => r.orderId ?? []) }),
  })
    .select("number")
    .lean();
  const numberOf = new Map(orders.map((o) => [o._id.toHexString(), o.number]));
  const total = entryCount + failedCount;
  return {
    data: rows.map(({ orderId, ...row }) => ({
      ...row,
      order: orderId
        ? { id: orderId, number: numberOf.get(orderId) ?? "" }
        : null,
    })),
    total,
    // Nothing matches, or nothing yet: the page words them differently.
    empty:
      total === 0 &&
      !(account && (await LedgerEntry.exists({ accountId: account._id }))) &&
      !(await Deposit.exists({
        userId,
        status: trusted({ $in: UNMOVED }),
      })),
  };
}

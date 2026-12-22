import { trusted, type Types } from "mongoose";

import { Order } from "../orders/order.model.js";
import { Account } from "./account.model.js";
import { LedgerEntry, type LedgerEntryFields } from "./ledger-entry.model.js";
import { walletOf } from "./ledger.service.js";
import type { TransactionsQuery } from "./wallet.schemas.js";
import type { Transaction, Wallet } from "./wallet.types.js";

const DAY_MS = 24 * 60 * 60 * 1000;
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

/** The wallet's entries, newest first, with the balance each one left. */
export async function listTransactions(
  userId: Types.ObjectId,
  { type, period, page }: TransactionsQuery,
): Promise<{ data: Transaction[]; total: number; empty: boolean }> {
  const account = await Account.findOne({ owner: walletOf(userId) })
    .select("_id")
    .lean();
  if (!account) return { data: [], total: 0, empty: true };
  const filter = {
    accountId: account._id,
    bucket: "available" as const,
    ...(type !== "all" && { kind: trusted({ $in: KINDS_OF[type] }) }),
    ...(period !== "all" && {
      at: trusted({ $gte: daysAgo(period === "30d" ? 30 : 90) }),
    }),
  };
  const [entries, total] = await Promise.all([
    LedgerEntry.find(filter)
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * TRANSACTIONS_PER_PAGE)
      .limit(TRANSACTIONS_PER_PAGE)
      .lean(),
    LedgerEntry.countDocuments(filter),
  ]);
  const orders = await Order.find({
    _id: trusted({ $in: entries.flatMap((e) => e.ref.orderId ?? []) }),
  })
    .select("number")
    .lean();
  const numberOf = new Map(orders.map((o) => [o._id.toHexString(), o.number]));
  return {
    data: entries.map(({ _id, kind, amount, balanceAfter, at, ref }) => {
      const orderId = ref.orderId?.toHexString();
      return {
        id: _id.toHexString(),
        kind,
        amount,
        balance: balanceAfter,
        at,
        order: orderId
          ? { id: orderId, number: numberOf.get(orderId) ?? "" }
          : null,
        shipment: !!ref.shipmentId,
      };
    }),
    total,
    // Nothing matches, or nothing yet: the page words them differently.
    empty:
      total === 0 && !(await LedgerEntry.exists({ accountId: account._id })),
  };
}

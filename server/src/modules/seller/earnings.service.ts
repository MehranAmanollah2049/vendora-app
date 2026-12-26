// Earnings and withdrawals, the seller's side (PRD §4.24). Admins approve or
// reject withdrawals in the admin panel (10M), auto-process in 11.
import { trusted, Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { isDuplicateKeyError } from "../../lib/errors.js";
import { scheduleAuto } from "../autoprocess/auto-schedule.js";
import { approveOwn } from "../autoprocess/autoprocess.service.js";
import { Order } from "../orders/order.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { storeChannel } from "../realtime/realtime.service.js";
import { readSettings } from "../settings/settings.service.js";
import { Account, type AccountOwner } from "../wallet/account.model.js";
import { LedgerEntry } from "../wallet/ledger-entry.model.js";
import { postEntry } from "../wallet/ledger.service.js";
import {
  Withdrawal,
  type WithdrawalFields,
} from "../wallet/withdrawal.model.js";
import type { LedgerQuery, WithdrawalInput } from "./seller.schemas.js";
import type {
  SellerEarnings,
  SellerLedgerEntry,
  SellerWithdrawal,
} from "./seller.types.js";

export const LEDGER_PER_PAGE = 20;
export const WITHDRAWALS_PER_PAGE = 20;

const ownerOf = (storeId: Types.ObjectId): AccountOwner =>
  `store:${storeId.toHexString()}`;

const last4 = (iban: string) => iban.slice(-4);

const toWithdrawal = (w: WithdrawalFields): SellerWithdrawal => ({
  id: w._id.toHexString(),
  amount: w.amount,
  ibanLast4: last4(w.bank.iban),
  status: w.status,
  reason: w.status === "rejected" ? (w.reason ?? null) : null,
  createdAt: w.createdAt,
});

/** The balances, what was earned and paid, and the bank to prefill. */
export async function getEarnings(
  storeId: Types.ObjectId,
): Promise<SellerEarnings> {
  const [account, commission, last, settings] = await Promise.all([
    Account.findOne({ owner: ownerOf(storeId) }).lean(),
    Shipment.aggregate<{ total: number }>([
      { $match: { storeId, status: "delivered" } },
      { $group: { _id: null, total: { $sum: "$commission" } } },
    ]),
    Withdrawal.findOne({ storeId }).sort({ _id: -1 }).select("bank").lean(),
    readSettings(),
  ]);
  const released = account
    ? await LedgerEntry.aggregate<{ total: number }>([
        {
          $match: {
            accountId: account._id,
            bucket: "available",
            kind: "sale_released",
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
    : [];
  const pending = account?.pending ?? 0;
  return {
    available: account?.available ?? 0,
    pending,
    lifetimeNet: (released[0]?.total ?? 0) + pending,
    commissionPaid: commission[0]?.total ?? 0,
    commissionRate: settings.commissionRate,
    bank: last ? { ...last.bank } : null,
  };
}

/** The store's ledger, newest first, 20 a page. `empty`: nothing ever moved
 * (the page words it differently from an empty tab). */
export async function listLedger(
  storeId: Types.ObjectId,
  { bucket, page }: LedgerQuery,
): Promise<{ data: SellerLedgerEntry[]; total: number; empty: boolean }> {
  const account = await Account.findOne({ owner: ownerOf(storeId) })
    .select("_id")
    .lean();
  if (!account) return { data: [], total: 0, empty: true };
  const filter = {
    accountId: account._id,
    ...(bucket !== "all" && { bucket }),
  };
  const [entries, total] = await Promise.all([
    // `at` first: the demo seed's ids aren't in time order.
    LedgerEntry.find(filter)
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * LEDGER_PER_PAGE)
      .limit(LEDGER_PER_PAGE)
      .lean(),
    LedgerEntry.countDocuments(filter),
  ]);
  const [orders, withdrawals, any] = await Promise.all([
    Order.find({
      _id: trusted({ $in: entries.flatMap((e) => e.ref.orderId ?? []) }),
    })
      .select("number")
      .lean(),
    Withdrawal.find({
      _id: trusted({ $in: entries.flatMap((e) => e.ref.withdrawalId ?? []) }),
    })
      .select("bank.iban")
      .lean(),
    total > 0 || LedgerEntry.exists({ accountId: account._id }),
  ]);
  const numberOf = new Map(orders.map((o) => [o._id.toHexString(), o.number]));
  const ibanOf = new Map(
    withdrawals.map((w) => [w._id.toHexString(), w.bank.iban]),
  );
  return {
    data: entries.map(
      ({ _id, kind, bucket, amount, balanceAfter, at, ref }) => {
        const orderId = ref.orderId?.toHexString();
        const iban =
          ref.withdrawalId && ibanOf.get(ref.withdrawalId.toHexString());
        return {
          id: _id.toHexString(),
          kind,
          bucket,
          amount,
          balanceAfter,
          at,
          order: orderId
            ? { id: orderId, number: numberOf.get(orderId) ?? "" }
            : null,
          ibanLast4: iban ? last4(iban) : null,
        };
      },
    ),
    total,
    empty: !any,
  };
}

/** The store's withdrawals, newest first, 20 a page. */
export async function listWithdrawals(
  storeId: Types.ObjectId,
  page: number,
): Promise<{ data: SellerWithdrawal[]; total: number }> {
  const [rows, total] = await Promise.all([
    Withdrawal.find({ storeId })
      .sort({ _id: -1 })
      .skip((page - 1) * WITHDRAWALS_PER_PAGE)
      .limit(WITHDRAWALS_PER_PAGE)
      .lean(),
    Withdrawal.countDocuments({ storeId }),
  ]);
  return { data: rows.map(toWithdrawal), total };
}

/** "Withdraw" (PRD §4.24): the amount leaves `available` now and waits for
 * an admin (an admin's own store's goes through at once). The same key again
 * is the same withdrawal, never a second. */
export async function requestWithdrawal(
  user: { _id: Types.ObjectId; role: string },
  storeId: Types.ObjectId,
  key: string,
  { amount, holderName, iban }: WithdrawalInput,
): Promise<SellerWithdrawal> {
  const made = () => Withdrawal.findOne({ storeId, key }).lean();
  const existing = await made();
  if (existing) return toWithdrawal(existing);
  const admin = user.role === "admin";
  let saved: SellerWithdrawal;
  try {
    saved = await inTransaction(async (session) => {
      const [withdrawal] = await Withdrawal.create(
        [{ storeId, key, amount, bank: { holderName, iban } }],
        { session },
      );
      // Not enough available: `409 INSUFFICIENT_FUNDS`, and nothing is kept.
      await postEntry(session, {
        owner: ownerOf(storeId),
        bucket: "available",
        amount: -amount,
        kind: "withdrawal",
        ref: { withdrawalId: withdrawal!._id },
      });
      if (!admin) {
        afterCommit(session, "auto-process", () =>
          scheduleAuto("withdrawal", withdrawal!._id),
        );
      }
      afterCommit(session, "withdrawal event", () =>
        realtime().publish(storeChannel(storeId), "withdrawal.updated", {
          id: withdrawal!._id.toHexString(),
          status: "pending",
        }),
      );
      return toWithdrawal(withdrawal!.toObject());
    });
  } catch (error) {
    // Its twin, sent at the same moment, was faster.
    if (!isDuplicateKeyError(error)) throw error;
    const twin = await made();
    if (!twin) throw error;
    return toWithdrawal(twin);
  }
  if (!admin) return saved;
  await approveOwn("withdrawal", new Types.ObjectId(saved.id), user._id);
  return toWithdrawal((await made())!);
}

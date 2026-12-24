import { trusted, type ClientSession, type Types } from "mongoose";

import { afterCommit } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { ConflictError } from "../../lib/errors.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Account, type AccountOwner } from "./account.model.js";
import { LedgerEntry, type LedgerEntryFields } from "./ledger-entry.model.js";

export const walletOf = (userId: Types.ObjectId): AccountOwner =>
  `user:${userId.toHexString()}`;

/** Moves money, the only way a balance changes (PRD §3.12): the entry and the
 * balance together, in the transaction of what it is for. A wallet or a store
 * never goes below zero; the platform can, since it pays for its own discount
 * codes before it earns anything. */
export async function postEntry(
  session: ClientSession,
  {
    owner,
    bucket,
    amount,
    kind,
    ref,
    note,
  }: { owner: AccountOwner } & Pick<
    LedgerEntryFields,
    "bucket" | "amount" | "kind" | "ref" | "note"
  >,
): Promise<void> {
  if (amount === 0) return;
  const limited = amount < 0 && owner !== "platform";
  const account = await Account.findOneAndUpdate(
    { owner, ...(limited && { [bucket]: trusted({ $gte: -amount }) }) },
    { $inc: { [bucket]: amount } },
    // Nobody can owe on an account they never had.
    { session, upsert: !limited, returnDocument: "after" },
  ).lean();
  if (!account) {
    throw new ConflictError("INSUFFICIENT_FUNDS", "Not enough balance");
  }
  await LedgerEntry.create(
    [
      {
        accountId: account._id,
        bucket,
        amount,
        balanceAfter: account[bucket],
        kind,
        ref,
        note,
        at: new Date(),
      },
    ],
    { session },
  );
}

/** A buyer's wallet moves, and their open pages hear of it. */
export async function postToWallet(
  session: ClientSession,
  userId: Types.ObjectId,
  entry: Pick<LedgerEntryFields, "amount" | "kind" | "ref" | "note">,
): Promise<void> {
  await postEntry(session, {
    owner: walletOf(userId),
    bucket: "available",
    ...entry,
  });
  afterCommit(session, "wallet event", () =>
    realtime().publish(userChannel(userId), "wallet.updated", {}),
  );
}

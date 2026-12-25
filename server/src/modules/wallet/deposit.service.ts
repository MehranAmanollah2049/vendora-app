import { trusted, type Types } from "mongoose";

import { getEnv } from "../../config/env.js";
import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { payments } from "../../lib/drivers/payment.js";
import { NotFoundError } from "../../lib/errors.js";
import { localePath, type Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { notify } from "../notifications/notification.service.js";
import { Deposit, type DepositFields } from "./deposit.model.js";
import { postToWallet } from "./ledger.service.js";

export type PublicDeposit = Pick<DepositFields, "amount" | "status"> & {
  id: string;
};

export const toPublicDeposit = ({
  _id,
  amount,
  status,
}: DepositFields): PublicDeposit => ({ id: _id.toHexString(), amount, status });

/** "Top up" (PRD §4.10): the top-up and the page to pay it on. The same key
 * again is the same top-up, never a second one. */
export async function createDeposit(
  userId: Types.ObjectId,
  key: string,
  amount: number,
  locale: Locale,
): Promise<{ deposit: PublicDeposit; paymentUrl?: string }> {
  const made = () => Deposit.findOne({ userId, key }).lean();
  let deposit = await made();
  if (!deposit) {
    try {
      deposit = (await Deposit.create({ userId, key, amount })).toObject();
    } catch (error) {
      // Its twin, sent at the same moment, was faster.
      deposit = await made();
      if (!deposit) throw error;
    }
  }
  return {
    deposit: toPublicDeposit(deposit),
    paymentUrl: await paymentUrlOf(deposit, locale),
  };
}

async function paymentUrlOf(
  { _id, amount, status, url }: DepositFields,
  locale: Locale,
): Promise<string | undefined> {
  // Its page took an answer already.
  if (status !== "pending") return undefined;
  if (url) return url;
  const returnUrl = new URL(
    localePath(locale, "/account/wallet"),
    getEnv().APP_URL,
  );
  returnUrl.searchParams.set("deposit", _id.toHexString());
  const intent = await payments().createIntent({
    amount,
    depositId: _id.toHexString(),
    returnUrl: returnUrl.href,
  });
  const { matchedCount } = await Deposit.updateOne(
    { _id, intentId: null },
    { $set: { intentId: intent.id, url: intent.url } },
  );
  if (matchedCount === 1) return intent.url;
  return (await Deposit.findById(_id).lean())?.url;
}

/** Asks the provider whether a top-up was paid and credits the wallet, once.
 * Webhooks and the return page both come here, in any order. `declined`: the
 * gateway or its page said the card failed (its status alone can't tell a
 * decline from a page nobody used yet). */
export async function confirmDeposit(
  intentId: string,
  declined = false,
): Promise<void> {
  const deposit = await Deposit.findOne({ intentId }).lean();
  if (!deposit || deposit.status === "paid") return;
  const intent = await payments().retrieveIntent(intentId);
  const noted =
    intent?.status === "pending"
      ? "processing"
      : intent?.status === "canceled" ||
          (intent?.status === "requires_payment" && declined)
        ? "failed"
        : null;
  if (noted) {
    // Only shown in the list; a payment that still comes is credited.
    await Deposit.updateOne(
      { _id: deposit._id, status: trusted({ $ne: "paid" }) },
      { $set: { status: noted } },
    );
  }
  if (intent?.status !== "succeeded") return;
  if (intent.amount !== deposit.amount) {
    logger.error({ depositId: deposit._id, intentId }, "paid amount is wrong");
    return;
  }
  await inTransaction(async (session) => {
    const paid = await Deposit.findOneAndUpdate(
      { _id: deposit._id, status: trusted({ $ne: "paid" }) },
      { $set: { status: "paid", paidAt: new Date() } },
      { session },
    ).lean();
    if (!paid) return;
    await postToWallet(session, paid.userId, {
      amount: paid.amount,
      kind: "deposit",
      ref: { paymentIntentId: intentId },
    });
    afterCommit(session, "top-up notice", () =>
      notify(paid.userId, {
        category: "payments",
        type: "wallet.topped_up",
        params: { amount: paid.amount / 100 },
        link: "/account/wallet",
      }),
    );
  });
}

/** The buyer is back from the payment page, maybe before the webhook. */
export async function verifyDeposit(
  userId: Types.ObjectId,
  id: string,
  failed = false,
): Promise<PublicDeposit> {
  const find = () => Deposit.findOne({ _id: id, userId }).lean();
  const deposit = await find();
  if (!deposit) throw new NotFoundError("Top-up not found");
  if (deposit.intentId) await confirmDeposit(deposit.intentId, failed);
  return toPublicDeposit((await find())!);
}

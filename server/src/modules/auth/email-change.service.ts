// Changing the sign-in email (PRD §5, §4.19): the new address is kept as
// `pendingEmail` and gets a 30-minute link; the account keeps its email until
// the link is opened. A newer request replaces the pending one, and its link
// kills the older one (`issueOneTimeToken` keeps only the newest).
import { trusted } from "mongoose";

import { getEnv } from "../../config/env.js";
import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { afterResponse } from "../../lib/after-response.js";
import { sendMail } from "../../lib/drivers/mail.js";
import {
  confirmEmailChangeEmail,
  emailChangedEmail,
} from "../../lib/email-templates.js";
import {
  AppError,
  ConflictError,
  isDuplicateKeyError,
  ValidationError,
} from "../../lib/errors.js";
import { localePath, type Locale } from "../../lib/locale.js";
import { notify } from "../notifications/notification.service.js";
import { User, type UserDocument } from "../users/user.model.js";
import type { UserFields } from "../users/user.types.js";
import { OneTimeToken } from "./one-time-token.model.js";
import {
  consumeToken,
  findLiveToken,
  issueOneTimeToken,
} from "./one-time-token.service.js";

/** A change waiting for its link; only its owner ever sees it. */
export type EmailChange = { email: string; expiresAt: string };

const TAKEN = "An account with this email already exists";

/** One answer for unknown, expired, used and superseded links. */
export class InvalidConfirmLinkError extends AppError {
  constructor() {
    super(
      404,
      "TOKEN_INVALID_OR_EXPIRED",
      "This confirmation link is invalid or has expired",
    );
  }
}

/** The pending change while its link still works, else `null`. */
export async function emailChangeOf(
  user: UserFields,
  now = new Date(),
): Promise<EmailChange | null> {
  if (!user.pendingEmail) return null;
  const link = await OneTimeToken.findOne({
    type: "verify_email",
    userId: user._id,
    usedAt: null,
    expiresAt: trusted({ $gt: now }),
  });
  return link
    ? { email: user.pendingEmail, expiresAt: link.expiresAt.toISOString() }
    : null;
}

/**
 * `POST /me/email`: emails a confirm link to the new address, in the page's
 * language. The signed-in owner may learn the address is taken; the swap
 * checks again, since someone may take it meanwhile.
 */
export async function requestEmailChange(
  user: UserDocument,
  newEmail: string,
  locale: Locale,
): Promise<EmailChange> {
  if (newEmail === user.email) {
    throw new ValidationError({ newEmail: "This is already your email" });
  }
  if (await User.exists({ email: newEmail })) {
    throw new ConflictError("EMAIL_TAKEN", TAKEN, {
      fields: { newEmail: TAKEN },
    });
  }

  const token = await issueOneTimeToken("verify_email", user._id);
  user.pendingEmail = newEmail;
  await user.save();
  const url = new URL(localePath(locale, "/confirm-email"), getEnv().APP_URL);
  url.searchParams.set("token", token);
  try {
    await sendMail({
      to: newEmail,
      ...confirmEmailChangeEmail(url.href, locale),
    });
  } catch {
    await OneTimeToken.deleteMany({ userId: user._id, type: "verify_email" });
    await User.updateOne(
      { _id: user._id, pendingEmail: newEmail },
      { $set: { pendingEmail: null } },
    );
    throw new AppError(
      502,
      "EMAIL_FAILED",
      "The confirmation email couldn't be sent. Try again in a moment",
    );
  }
  return (await emailChangeOf(user))!;
}

/**
 * `POST /auth/confirm-email`: the pending address becomes the account's
 * email, verified now. Works in any browser, signed in or not. Reset links
 * sent to the old address stop working, and that address gets a note.
 */
export async function confirmEmailChange(
  token: string,
  locale: Locale,
): Promise<{ email: string }> {
  const record = await findLiveToken("verify_email", token);
  const owner =
    record &&
    (await User.findOne({
      _id: record.userId,
      status: "active",
      pendingEmail: trusted({ $type: "string" }),
    }));
  if (!owner?.pendingEmail) throw new InvalidConfirmLinkError();
  const { email: oldEmail, pendingEmail: newEmail } = owner;

  const now = new Date();
  try {
    await inTransaction(async (session) => {
      if (!(await consumeToken("verify_email", token, session, now))) {
        throw new InvalidConfirmLinkError();
      }
      const updated = await User.findOneAndUpdate(
        { _id: owner._id, status: "active", pendingEmail: newEmail },
        {
          $set: { email: newEmail, pendingEmail: null, emailVerifiedAt: now },
        },
        { session },
      );
      if (!updated) throw new InvalidConfirmLinkError();
      await OneTimeToken.deleteMany(
        { userId: owner._id, type: "password_reset" },
        { session },
      );
      afterCommit(session, "email changed notification", () =>
        notify(owner._id, {
          category: "security",
          type: "email.changed",
          params: { email: newEmail },
          link: "/account/profile",
        }),
      );
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("EMAIL_TAKEN", TAKEN);
    }
    throw error;
  }
  afterResponse("email changed note", () =>
    sendMail({ to: oldEmail, ...emailChangedEmail(newEmail, locale) }),
  );
  return { email: newEmail };
}

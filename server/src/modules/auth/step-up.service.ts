// The check before a sensitive action (PRD §5): payments, withdrawals and
// profile or settings changes. Only for accounts with two-factor sign-in or
// a passkey; one check (any method) lasts 10 minutes on that device, and a
// sign-in that passed a code or a passkey counts as one.
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";

import { AppError, ConflictError, ValidationError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import type { UserDocument } from "../users/user.model.js";
import {
  startVerifyChallenge,
  useVerifyCode,
  type StartedChallenge,
} from "./code-challenge.service.js";
import { Passkey } from "./passkey.model.js";
import { usePasskey } from "./passkey.service.js";
import { Session, type SessionFields } from "./session.model.js";
import {
  hasTwoFactor,
  useAppCode,
  useRecoveryCode,
} from "./two-factor.service.js";

export const VERIFY_WINDOW_MS = 10 * 60 * 1000;

/** `passkey` first: the client offers them in this order, and hides
 * `passkey` on a device that can't use one. `email` only for an account
 * with a passkey but no app, so a lost device can't lock it out. */
export type VerifyMethod = "passkey" | "app" | "recovery" | "email";

export async function verifyMethods(
  user: UserDocument,
): Promise<VerifyMethod[]> {
  const passkey = (await Passkey.exists({ userId: user._id })) !== null;
  const methods: VerifyMethod[] = passkey ? ["passkey"] : [];
  if (hasTwoFactor(user)) methods.push("app", "recovery");
  else if (passkey) methods.push("email");
  return methods;
}

export function verifiedUntil(session: SessionFields): Date | null {
  return session.verifiedAt
    ? new Date(session.verifiedAt.getTime() + VERIFY_WINDOW_MS)
    : null;
}

/** 403: do the check, then send the same request again. */
export class VerificationRequiredError extends AppError {
  constructor(methods: VerifyMethod[]) {
    super(403, "VERIFICATION_REQUIRED", "Confirm it's you first", {
      methods,
    });
  }
}

/** Passes when the account has nothing to check with, or this device
 * passed a check in the last 10 minutes. */
export async function assertVerified(
  user: UserDocument,
  session: SessionFields,
  now = new Date(),
): Promise<void> {
  const until = verifiedUntil(session);
  if (until && until > now) return;
  const methods = await verifyMethods(user);
  if (methods.length > 0) throw new VerificationRequiredError(methods);
}

async function markVerified(session: SessionFields, now: Date) {
  await Session.updateOne({ _id: session._id }, { $set: { verifiedAt: now } });
  return { verifiedUntil: new Date(now.getTime() + VERIFY_WINDOW_MS) };
}

const WRONG_CODE = "That code is wrong";

/** `POST /me/verify { code }`: the app's code, or the emailed one for an
 * account without the app. */
export async function verifyWithCode(
  user: UserDocument,
  session: SessionFields,
  code: string,
  now = new Date(),
) {
  const right = hasTwoFactor(user)
    ? await useAppCode(user, code, now)
    : await useVerifyCode(user, code, now);
  if (!right) throw new ValidationError({ code: WRONG_CODE });
  return markVerified(session, now);
}

/** `POST /me/verify/recovery { recoveryCode }`. */
export async function verifyWithRecoveryCode(
  user: UserDocument,
  session: SessionFields,
  recoveryCode: string,
  now = new Date(),
) {
  if (!(await useRecoveryCode(user, recoveryCode))) {
    throw new ValidationError({ recoveryCode: WRONG_CODE });
  }
  return markVerified(session, now);
}

/** `POST /me/verify/passkey { response }`: one of this person's passkeys. */
export async function verifyWithPasskey(
  user: UserDocument,
  session: SessionFields,
  response: AuthenticationResponseJSON,
  now = new Date(),
) {
  if (!(await usePasskey(response, user._id, now))) {
    throw new AppError(401, "PASSKEY_FAILED", "That passkey didn't work");
  }
  return markVerified(session, now);
}

/** `POST /me/verify/email`: emails a code, for accounts offered `email`. */
export async function sendVerifyEmail(
  user: UserDocument,
  locale: Locale,
  now = new Date(),
): Promise<StartedChallenge["challenge"]> {
  if (!(await verifyMethods(user)).includes("email")) {
    throw new ConflictError("CONFLICT", "Use your authenticator app");
  }
  return (await startVerifyChallenge(user, locale, now)).challenge;
}

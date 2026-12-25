// Sign-in codes (PRD §5). A correct password, or a sign-up, starts a
// challenge and emails a 6-digit code; the Session (and a new User) is created
// only once the code is confirmed. Every counter (tries, resends) changes through one conditional update, so
// parallel requests can't get past the limits.
// `sanitizeFilter` is on: operators the server writes itself are trusted.
import { trusted, type Types } from "mongoose";

import { authSettings } from "../../config/auth.js";
import { codeMatches, generateCode, hashCode } from "../../lib/codes.js";
import { sendMail, type MailMessage } from "../../lib/drivers/mail.js";
import {
  accountExistsEmail,
  signInCodeEmail,
  signUpCodeEmail,
} from "../../lib/email-templates.js";
import {
  AppError,
  ConflictError,
  RateLimitError,
  UnauthorizedError,
  isDuplicateKeyError,
} from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { consume } from "../../lib/rate-limit.js";
import { randomToken, sha256 } from "../../lib/tokens.js";
import { User, type UserDocument } from "../users/user.model.js";
import type { IssuedTokens } from "./auth.cookies.js";
import {
  CODE_RULES,
  CodeChallenge,
  type CodeChallengeFields,
  type CodePurpose,
} from "./code-challenge.model.js";
import type { SignInMethod } from "../notifications/notification.types.js";
import { createSession, type ClientInfo } from "./session.service.js";
import {
  hasTwoFactor,
  useAppCode,
  useRecoveryCode,
} from "./two-factor.service.js";

/** 5 / hour per email, sends and resends together: one inbox can't be
 * flooded with codes. Counted per purpose: a stranger signing up with
 * someone's email can't use up that person's sign-in codes, and the limit
 * can't show that an account is in use. */
const codeEmailLimit = (purpose: CodePurpose) => ({
  name: `code-email:${purpose}`,
  limit: 5,
  windowSeconds: 60 * 60,
});

/** The `challenge` shape of PRD §7.3. */
export type PublicChallenge = {
  purpose: CodePurpose;
  email: string;
  codeExpiresAt: string;
  resendAvailableAt: string;
  attemptsLeft: number;
  resendsLeft: number;
};

/** 401: wrong code, with the tries left on this challenge. */
export class CodeInvalidError extends AppError {
  constructor(attemptsLeft: number) {
    super(401, "CODE_INVALID", "That code is wrong", { attemptsLeft });
  }
}

/** 401: the code expired, was used up or replaced, or there is no live
 * challenge at all. The person starts again from the form. */
export class CodeExpiredError extends AppError {
  constructor() {
    super(401, "CODE_EXPIRED", "This code has expired. Start again");
  }
}

const seconds = (n: number) => n * 1000;

function toPublicChallenge(challenge: CodeChallengeFields): PublicChallenge {
  return {
    purpose: challenge.purpose,
    email: challenge.email,
    codeExpiresAt: challenge.codeExpiresAt.toISOString(),
    resendAvailableAt: new Date(
      challenge.lastSentAt.getTime() + seconds(CODE_RULES.resendAfterSeconds),
    ).toISOString(),
    attemptsLeft: Math.max(0, CODE_RULES.maxAttempts - challenge.attempts),
    // The app makes a new code every 30 s: nothing to resend.
    resendsLeft:
      challenge.purpose === "two_factor"
        ? 0
        : Math.max(0, CODE_RULES.maxResends - challenge.resendCount),
  };
}

/** A challenge that can still take a code: not used, not out of tries, and
 * its current code not expired. */
function liveFilter(now: Date) {
  return {
    usedAt: null,
    attempts: trusted({ $lt: CODE_RULES.maxAttempts }),
    codeExpiresAt: trusted({ $gt: now }),
    expiresAt: trusted({ $gt: now }),
  };
}

function codeExpiry(sentAt: Date, challengeExpiresAt: Date): Date {
  return new Date(
    Math.min(
      sentAt.getTime() + seconds(CODE_RULES.codeTtlSeconds),
      challengeExpiresAt.getTime(),
    ),
  );
}

async function send(to: string, email: Omit<MailMessage, "to">): Promise<void> {
  try {
    await sendMail({ to, ...email });
  } catch (err) {
    logger.error({ err }, "sign-in code email failed");
    throw new AppError(
      502,
      "EMAIL_FAILED",
      "The sign-in code couldn't be sent. Try again in a moment",
    );
  }
}

const codeEmail = (purpose: CodePurpose, code: string, locale: Locale) =>
  purpose === "sign_up"
    ? signUpCodeEmail(code, locale)
    : signInCodeEmail(code, locale);

export type StartedChallenge = {
  challengeId: string;
  challenge: PublicChallenge;
};

/**
 * Stores a new challenge and sends its email (`two_factor` has none). Any earlier challenge of the
 * same purpose for this email ends, so guesses can't be spread across
 * parallel challenges; the other purpose stays, so a stranger signing up with
 * someone's email can't end that person's sign-in. Returns the raw challenge
 * id for the `code_challenge` cookie; only its hash is stored.
 */
async function startChallenge(
  fields: Pick<CodeChallengeFields, "purpose" | "email"> &
    Partial<Pick<CodeChallengeFields, "userId" | "pending" | "method">>,
  code: string | null,
  email: Omit<MailMessage, "to"> | null,
  now: Date,
): Promise<StartedChallenge> {
  if (email) await consume(codeEmailLimit(fields.purpose), fields.email, now);

  const challengeId = randomToken();
  const expiresAt = new Date(
    now.getTime() + seconds(CODE_RULES.challengeTtlSeconds),
  );
  const challenge = await CodeChallenge.create({
    ...fields,
    challengeHash: sha256(challengeId),
    codeHash: code && hashCode(code, authSettings().codeSecret),
    lastSentAt: now,
    codeExpiresAt: codeExpiry(now, expiresAt),
    expiresAt,
  });
  await CodeChallenge.updateMany(
    {
      email: fields.email,
      purpose: fields.purpose,
      usedAt: null,
      _id: trusted({ $ne: challenge._id }),
    },
    { $set: { usedAt: now } },
  );

  if (!email) return { challengeId, challenge: toPublicChallenge(challenge) };
  try {
    await send(fields.email, email);
  } catch (error) {
    await CodeChallenge.deleteOne({ _id: challenge._id });
    throw error;
  }
  return { challengeId, challenge: toPublicChallenge(challenge) };
}

/** Starts a `sign_in` challenge after a correct password and emails its
 * code. */
export function startSignInChallenge(
  user: UserDocument,
  locale: Locale,
  now = new Date(),
): Promise<StartedChallenge> {
  const code = generateCode();
  return startChallenge(
    { purpose: "sign_in", userId: user._id, email: user.email },
    code,
    codeEmail("sign_in", code, locale),
    now,
  );
}

/** Starts a `two_factor` challenge: the first step (`method`) is done, the
 * app code is still due. */
export function startTwoFactorChallenge(
  user: UserDocument,
  method: SignInMethod,
  now = new Date(),
): Promise<StartedChallenge> {
  return startChallenge(
    { purpose: "two_factor", userId: user._id, email: user.email, method },
    null,
    null,
    now,
  );
}

/** What a sign-in without the emailed code (Google, Telegram) ends with: a
 * Session, or the app-code step when two-factor sign-in is on. */
export type SignInStep = { tokens: IssuedTokens } | StartedChallenge;

export async function finishSignIn(
  user: UserDocument,
  method: SignInMethod,
  client: ClientInfo,
  now = new Date(),
): Promise<SignInStep> {
  if (hasTwoFactor(user)) return startTwoFactorChallenge(user, method, now);
  return { tokens: await createSession(user, method, client, now) };
}

/**
 * Starts a `sign_up` challenge. With a free email it holds the account to
 * create and the code is emailed. With a `taken` one it
 * looks the same but has no code, so it can never be confirmed, and the
 * owner gets a notice instead.
 */
export function startSignUpChallenge(
  account: { name: string; email: string; passwordHash: string },
  taken: boolean,
  locale: Locale,
  now = new Date(),
): Promise<StartedChallenge> {
  const { email, ...pending } = account;
  if (taken) {
    return startChallenge(
      { purpose: "sign_up", email },
      null,
      accountExistsEmail(locale),
      now,
    );
  }
  const code = generateCode();
  return startChallenge(
    { purpose: "sign_up", email, pending },
    code,
    codeEmail("sign_up", code, locale),
    now,
  );
}

/** The live challenge behind the cookie, if any. */
async function findLive(challengeId: string | undefined, now: Date) {
  if (!challengeId) return null;
  return CodeChallenge.findOne({
    challengeHash: sha256(challengeId),
    ...liveFilter(now),
  });
}

/** `GET /auth/code`: the live challenge behind the cookie, if any. */
export async function getChallenge(
  challengeId: string | undefined,
  now = new Date(),
): Promise<PublicChallenge | undefined> {
  const challenge = await findLive(challengeId, now);
  return challenge ? toPublicChallenge(challenge) : undefined;
}

async function endChallenge(id: Types.ObjectId, now: Date): Promise<void> {
  await CodeChallenge.updateOne(
    { _id: id, usedAt: null },
    { $set: { usedAt: now } },
  );
}

/** The account a `sign_in` or `two_factor` challenge belongs to, if it may
 * still sign in. */
async function signInUser(
  challenge: CodeChallengeFields,
): Promise<UserDocument | undefined> {
  const user = await User.findById(challenge.userId);
  return user?.status === "active" ? user : undefined;
}

/** The User a confirmed sign-up makes: always role `user`, email verified.
 * If the email got an account meanwhile, the sign-up just ends. */
async function createUser(
  challenge: CodeChallengeFields,
  now: Date,
): Promise<UserDocument> {
  if (!challenge.pending) throw new CodeExpiredError();
  const { name, passwordHash } = challenge.pending;
  try {
    return await User.create({
      name,
      email: challenge.email,
      passwordHash,
      emailVerifiedAt: now,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new CodeExpiredError();
    throw error;
  }
}

/** Whether `code` is right for this challenge. An app or recovery code is
 * spent here, so it never works twice. */
async function codeIsRight(
  challenge: CodeChallengeFields,
  code: string,
  kind: CodeKind,
  now: Date,
): Promise<boolean> {
  if (challenge.purpose !== "two_factor") {
    return (
      kind === "code" &&
      challenge.codeHash !== null &&
      codeMatches(code, challenge.codeHash, authSettings().codeSecret)
    );
  }
  const user = await signInUser(challenge);
  if (!user) return false;
  return kind === "code"
    ? useAppCode(user, code, now)
    : useRecoveryCode(user, code);
}

/** `code`: the 6 digits (emailed, or from the app); `recovery`: a recovery
 * code, `two_factor` only. */
export type CodeKind = "code" | "recovery";

/**
 * `POST /auth/code/verify` and `/auth/code/recovery`. A try is reserved
 * before the code is compared, so of many parallel guesses at most the tries
 * left are ever checked. The right code spends the challenge and creates the
 * Session (and, for a sign-up, the User).
 */
export async function verifyCode(
  challengeId: string | undefined,
  code: string,
  kind: CodeKind,
  client: ClientInfo,
  locale: Locale,
  now = new Date(),
): Promise<{ user: UserDocument; tokens: IssuedTokens }> {
  if (!challengeId) throw new CodeExpiredError();
  const reserved = await CodeChallenge.findOneAndUpdate(
    { challengeHash: sha256(challengeId), ...liveFilter(now) },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  );
  if (!reserved) throw new CodeExpiredError();

  if (!(await codeIsRight(reserved, code, kind, now))) {
    const attemptsLeft = CODE_RULES.maxAttempts - reserved.attempts;
    if (attemptsLeft > 0) throw new CodeInvalidError(attemptsLeft);
    await endChallenge(reserved._id, now);
    throw new CodeExpiredError();
  }

  // Spend it, unless a resend replaced the code meanwhile.
  const spent = await CodeChallenge.findOneAndUpdate(
    { _id: reserved._id, usedAt: null, codeHash: reserved.codeHash },
    { $set: { usedAt: now } },
    { returnDocument: "after" },
  );
  if (!spent) throw new CodeExpiredError();

  const user =
    spent.purpose === "sign_up"
      ? await createUser(spent, now)
      : await signInUser(spent);
  if (!user) {
    // Deactivated between the two steps.
    throw new UnauthorizedError(
      "INVALID_CREDENTIALS",
      "Invalid email or password",
    );
  }

  user.lastLoginAt = now;
  user.locale = locale;
  await user.save();
  const method = spent.method ?? "password";
  // Every code step (emailed or app) counts as a check.
  return {
    user,
    tokens: await createSession(user, method, client, now, { verified: true }),
  };
}

/**
 * `POST /auth/code/resend`: a new code replaces the old one, which stops
 * working at once. Allowed 60 s after the last send, at most 3 times; the
 * tries left carry over.
 */
export async function resendCode(
  challengeId: string | undefined,
  locale: Locale,
  now = new Date(),
): Promise<PublicChallenge> {
  const current = await findLive(challengeId, now);
  if (!current) throw new CodeExpiredError();
  if (current.purpose === "two_factor") {
    throw new ConflictError(
      "CONFLICT",
      "The code is in your authenticator app",
    );
  }

  const secondsUntil = (time: number) =>
    Math.ceil((time - now.getTime()) / 1000);
  if (current.resendCount >= CODE_RULES.maxResends) {
    // No resend left: the person can still type the current code.
    throw new RateLimitError(secondsUntil(current.codeExpiresAt.getTime()));
  }
  const wait = secondsUntil(
    current.lastSentAt.getTime() + seconds(CODE_RULES.resendAfterSeconds),
  );
  if (wait > 0) throw new RateLimitError(wait);

  if (current.purpose === "sign_in" && !(await signInUser(current))) {
    await endChallenge(current._id, now);
    throw new CodeExpiredError();
  }
  await consume(codeEmailLimit(current.purpose), current.email, now);

  // A taken-email sign-up has no code: its resend looks the same but sends
  // nothing, since the owner already got the notice.
  const code = current.codeHash && generateCode();
  const updated = await CodeChallenge.findOneAndUpdate(
    {
      _id: current._id,
      ...liveFilter(now),
      resendCount: trusted({ $lt: CODE_RULES.maxResends }),
      lastSentAt: current.lastSentAt,
    },
    {
      $set: {
        codeHash: code && hashCode(code, authSettings().codeSecret),
        lastSentAt: now,
        codeExpiresAt: codeExpiry(now, current.expiresAt),
      },
      $inc: { resendCount: 1 },
    },
    { returnDocument: "after" },
  );
  // A parallel resend got there first.
  if (!updated) throw new RateLimitError(CODE_RULES.resendAfterSeconds);

  if (code) {
    await send(current.email, codeEmail(current.purpose, code, locale));
  }
  return toPublicChallenge(updated);
}

/** Emails the code for the check before a sensitive action. Its cookie isn't
 * needed: a signed-in person has one such code at a time. */
export function startVerifyChallenge(
  user: UserDocument,
  locale: Locale,
  now = new Date(),
): Promise<StartedChallenge> {
  const code = generateCode();
  // shortcut: sends the sign-in code email; write a "confirm it's you"
  // email once its wording confuses people.
  return startChallenge(
    { purpose: "verify", userId: user._id, email: user.email },
    code,
    signInCodeEmail(code, locale),
    now,
  );
}

/** The emailed check code: a try is reserved first, as in `verifyCode`. */
export async function useVerifyCode(
  user: UserDocument,
  code: string,
  now = new Date(),
): Promise<boolean> {
  const reserved = await CodeChallenge.findOneAndUpdate(
    { purpose: "verify", userId: user._id, ...liveFilter(now) },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  );
  if (
    !reserved?.codeHash ||
    !codeMatches(code, reserved.codeHash, authSettings().codeSecret)
  ) {
    return false;
  }
  const spent = await CodeChallenge.updateOne(
    { _id: reserved._id, usedAt: null, codeHash: reserved.codeHash },
    { $set: { usedAt: now } },
  );
  return spent.modifiedCount === 1;
}

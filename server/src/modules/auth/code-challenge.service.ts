// Sign-in codes (PRD §5). A correct password starts a challenge and emails a
// 6-digit code; the Session is created only once the code is confirmed. Every
// counter (tries, resends) changes through one conditional update, so
// parallel requests can't get past the limits.
// `sanitizeFilter` is on: operators the server writes itself are trusted.
import { trusted, type Types } from "mongoose";

import { authSettings } from "../../config/auth.js";
import { codeMatches, generateCode, hashCode } from "../../lib/codes.js";
import { sendMail } from "../../lib/drivers/mail.js";
import { signInCodeEmail } from "../../lib/email-templates.js";
import {
  AppError,
  RateLimitError,
  UnauthorizedError,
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
import { createSession, type ClientInfo } from "./session.service.js";

/** 5 / hour per email, sends and resends together: one inbox can't be
 * flooded with codes. */
const CODE_EMAIL_LIMIT = {
  name: "code-email:email",
  limit: 5,
  windowSeconds: 60 * 60,
};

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
    resendsLeft: Math.max(0, CODE_RULES.maxResends - challenge.resendCount),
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

async function emailCode(
  to: string,
  code: string,
  locale: Locale,
): Promise<void> {
  try {
    await sendMail({ to, ...signInCodeEmail(code, locale) });
  } catch (err) {
    logger.error({ err }, "sign-in code email failed");
    throw new AppError(
      502,
      "EMAIL_FAILED",
      "The sign-in code couldn't be sent. Try again in a moment",
    );
  }
}

/**
 * Starts a `sign_in` challenge after a correct password and emails its code.
 * Any earlier challenge for this email ends, so guesses can't be spread
 * across parallel challenges. Returns the raw challenge id for the
 * `code_challenge` cookie; only its hash is stored.
 */
export async function startSignInChallenge(
  user: UserDocument,
  locale: Locale,
  now = new Date(),
): Promise<{ challengeId: string; challenge: PublicChallenge }> {
  await consume(CODE_EMAIL_LIMIT, user.email, now);

  const challengeId = randomToken();
  const code = generateCode();
  const expiresAt = new Date(
    now.getTime() + seconds(CODE_RULES.challengeTtlSeconds),
  );
  const challenge = await CodeChallenge.create({
    purpose: "sign_in",
    challengeHash: sha256(challengeId),
    userId: user._id,
    email: user.email,
    codeHash: hashCode(code, authSettings().codeSecret),
    lastSentAt: now,
    codeExpiresAt: codeExpiry(now, expiresAt),
    expiresAt,
  });
  await CodeChallenge.updateMany(
    {
      email: user.email,
      usedAt: null,
      _id: trusted({ $ne: challenge._id }),
    },
    { $set: { usedAt: now } },
  );

  try {
    await emailCode(user.email, code, locale);
  } catch (error) {
    await CodeChallenge.deleteOne({ _id: challenge._id });
    throw error;
  }
  return { challengeId, challenge: toPublicChallenge(challenge) };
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

/** The account a challenge belongs to, if it may still sign in. */
async function signInUser(
  challenge: CodeChallengeFields,
): Promise<UserDocument | undefined> {
  const user = await User.findById(challenge.userId);
  return user?.status === "active" ? user : undefined;
}

/**
 * `POST /auth/code/verify`. A try is reserved before the code is compared,
 * so of many parallel guesses at most the tries left are ever checked. The
 * right code spends the challenge and creates the Session.
 */
export async function verifyCode(
  challengeId: string | undefined,
  code: string,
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

  if (!codeMatches(code, reserved.codeHash, authSettings().codeSecret)) {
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

  const user = await signInUser(spent);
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
  return { user, tokens: await createSession(user._id, client, now) };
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

  const user = await signInUser(current);
  if (!user) {
    await endChallenge(current._id, now);
    throw new CodeExpiredError();
  }
  await consume(CODE_EMAIL_LIMIT, current.email, now);

  const code = generateCode();
  const updated = await CodeChallenge.findOneAndUpdate(
    {
      _id: current._id,
      ...liveFilter(now),
      resendCount: trusted({ $lt: CODE_RULES.maxResends }),
      lastSentAt: current.lastSentAt,
    },
    {
      $set: {
        codeHash: hashCode(code, authSettings().codeSecret),
        lastSentAt: now,
        codeExpiresAt: codeExpiry(now, current.expiresAt),
      },
      $inc: { resendCount: 1 },
    },
    { returnDocument: "after" },
  );
  // A parallel resend got there first.
  if (!updated) throw new RateLimitError(CODE_RULES.resendAfterSeconds);

  await emailCode(user.email, code, locale);
  return toPublicChallenge(updated);
}

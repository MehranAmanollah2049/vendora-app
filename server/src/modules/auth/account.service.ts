// The signed-in person's own sign-in settings (PRD §12.6 Profile & security):
// password, devices and connected accounts. Each change tells them through a
// `security` notification (PRD §4.19).
import { isValidObjectId, trusted, Types } from "mongoose";

import { afterResponse } from "../../lib/after-response.js";
import { realtime } from "../../lib/drivers/realtime.js";
import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { passwordProblem } from "../../lib/password-policy.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { notify } from "../notifications/notification.service.js";
import type { NotificationContent } from "../notifications/notification.types.js";
import { userChannel } from "../realtime/realtime.service.js";
import { User, type UserDocument } from "../users/user.model.js";
import { emailChangeOf, type EmailChange } from "./email-change.service.js";
import { isSessionLive, Session, type SessionFields } from "./session.model.js";
import {
  verifiedUntil,
  verifyMethods,
  type VerifyMethod,
} from "./step-up.service.js";
import { verifyTelegramToken } from "./telegram.service.js";

export type Provider = "google" | "telegram";

/** `GET /me/security`. */
export type Security = {
  hasPassword: boolean;
  emailChange: EmailChange | null;
  google: boolean;
  /** `username` may be `null`: Telegram accounts need not have one. */
  telegram: { username: string | null } | null;
  /** Null while two-factor sign-in is off (or set up but not confirmed). */
  twoFactor: { recoveryCodesLeft: number } | null;
  /** The check before sensitive actions (PRD §5): how this account can pass
   * it (none: never asked) and until when this device has. */
  verification: { methods: VerifyMethod[]; verifiedUntil: string | null };
};

/** One of your signed-in devices (`GET /me/sessions`). */
export type MySession = {
  id: string;
  device: string;
  createdAt: string;
  lastUsedAt: string;
  /** The session making this request: "This device". */
  current: boolean;
};

export function tell(
  userId: Types.ObjectId,
  content: Extract<NotificationContent, { category: "security" }>,
): void {
  afterResponse(`${content.type} notification`, () =>
    notify(userId, { ...content, link: "/account/profile" }),
  );
}

export async function securityOf(
  user: UserDocument,
  session: SessionFields,
): Promise<Security> {
  return {
    hasPassword: user.passwordHash !== null,
    emailChange: await emailChangeOf(user),
    google: user.googleId !== null,
    telegram:
      user.telegramId === null ? null : { username: user.telegramUsername },
    twoFactor: user.twoFactor?.enabledAt
      ? { recoveryCodesLeft: user.twoFactor.recoveryCodes.length }
      : null,
    verification: {
      methods: await verifyMethods(user),
      verifiedUntil: verifiedUntil(session)?.toISOString() ?? null,
    },
  };
}

const WRONG_PASSWORD = "That isn't your current password";

/**
 * `PATCH /me/password`: needs the current password, applies the policy, then
 * signs out every other device; this one stays signed in. An account made
 * with Google has none yet: it sets one through the reset email.
 */
export async function changePassword(
  user: UserDocument,
  session: SessionFields,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  const oldHash = user.passwordHash;
  if (!oldHash) {
    throw new ConflictError(
      "NO_PASSWORD",
      "This account has no password yet. Set one with the reset email",
    );
  }
  if (!(await verifyPassword(oldHash, input.currentPassword))) {
    throw new ValidationError({ currentPassword: WRONG_PASSWORD });
  }
  const problem = passwordProblem(input.newPassword, user.email);
  if (problem) throw new ValidationError({ newPassword: problem });
  if (input.newPassword === input.currentPassword) {
    throw new ValidationError({
      newPassword: "Choose a password you aren't using now",
    });
  }

  // Compare-and-swap on the old hash: of two changes made with the same
  // current password, only the first one wins.
  const updated = await User.updateOne(
    { _id: user._id, passwordHash: oldHash },
    { $set: { passwordHash: await hashPassword(input.newPassword) } },
  );
  if (updated.modifiedCount === 0) {
    throw new ValidationError({ currentPassword: WRONG_PASSWORD });
  }
  await endSessions(user._id, { exceptId: session._id }, "password_changed");
  tell(user._id, {
    category: "security",
    type: "password.changed",
    params: {},
  });
}

/** Ends sessions, then tells the user's devices to recheck `/me`: the ended
 * ones get a `401` and sign out on the spot. */
async function endSessions(
  userId: Types.ObjectId,
  which: { id?: Types.ObjectId; exceptId?: Types.ObjectId },
  reason: "logout" | "password_changed",
) {
  const ended = await Session.updateMany(
    {
      userId,
      revokedAt: null,
      ...(which.id && { _id: which.id }),
      ...(which.exceptId && { _id: trusted({ $ne: which.exceptId }) }),
    },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );
  if (ended.modifiedCount > 0) {
    afterResponse("sessions ended event", () =>
      realtime().publish(userChannel(userId), "me.updated", {}),
    );
  }
  return ended;
}

/** Your live sessions, most recently used first. */
export async function listSessions(
  userId: Types.ObjectId,
  current: SessionFields,
): Promise<MySession[]> {
  const now = new Date();
  const sessions = await Session.find({ userId, revokedAt: null })
    .sort({ lastUsedAt: -1, _id: -1 })
    .lean();
  return sessions
    .filter((s) => isSessionLive(s, now))
    .map((s) => ({
      id: s._id.toHexString(),
      device: s.deviceLabel,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastUsedAt.toISOString(),
      current: s._id.equals(current._id),
    }));
}

/**
 * `DELETE /me/sessions/:id`: signs one device out; its next request is a
 * `401`. Someone else's session, an unknown id and an ended one are all
 * `404`. Returns whether it was this device, whose cookies then go too.
 */
export async function endSession(
  userId: Types.ObjectId,
  current: SessionFields,
  id: string,
): Promise<{ current: boolean }> {
  const ended = isValidObjectId(id)
    ? await endSessions(userId, { id: new Types.ObjectId(id) }, "logout")
    : { modifiedCount: 0 };
  if (ended.modifiedCount === 0) throw new NotFoundError("Session not found");
  return { current: current._id.equals(id) };
}

/** `POST /auth/logout-all`: every device but this one. */
export async function endOtherSessions(
  userId: Types.ObjectId,
  current: SessionFields,
): Promise<void> {
  await endSessions(userId, { exceptId: current._id }, "logout");
}

/**
 * `POST /me/telegram`: connects the Telegram account the ID token proves.
 * One held by another user is refused; your own just refreshes its username.
 */
export async function connectTelegram(
  user: UserDocument,
  idToken: string,
): Promise<void> {
  const { telegramId, username } = await verifyTelegramToken(idToken);
  const was = user.telegramId;
  const taken = () =>
    new ConflictError(
      "TELEGRAM_ALREADY_LINKED",
      "That Telegram account is connected to another account",
    );
  if (await User.exists({ _id: trusted({ $ne: user._id }), telegramId })) {
    throw taken();
  }
  user.telegramId = telegramId;
  user.telegramUsername = username;
  try {
    await user.save();
  } catch (error) {
    // Another account connected it a moment ago (the unique index).
    if (isDuplicateKeyError(error)) throw taken();
    throw error;
  }
  if (was !== telegramId) {
    tell(user._id, {
      category: "security",
      type: "account.connected",
      params: { provider: "telegram" },
    });
  }
}

/**
 * `DELETE /me/google`, `DELETE /me/telegram`. Always allowed: every account
 * can still sign in with its email, and one without a password gets one
 * through "Forgot password". Nothing connected changes nothing.
 */
export async function disconnect(
  userId: Types.ObjectId,
  provider: Provider,
): Promise<void> {
  const field = provider === "google" ? "googleId" : "telegramId";
  const before = await User.findOneAndUpdate(
    { _id: userId, [field]: trusted({ $type: "string" }) },
    {
      $set:
        provider === "google"
          ? { googleId: null }
          : { telegramId: null, telegramUsername: null },
    },
  );
  if (before) {
    tell(userId, {
      category: "security",
      type: "account.disconnected",
      params: { provider },
    });
  }
}

/** Google's callback in connect mode: links the account Google vouches for.
 * One linked to another user is refused. */
export async function connectGoogle(
  userId: Types.ObjectId,
  googleId: string,
): Promise<boolean> {
  try {
    const before = await User.findOneAndUpdate(
      {
        _id: userId,
        status: "active",
        googleId: trusted({ $in: [null, googleId] }),
      },
      { $set: { googleId } },
    );
    if (!before) return false;
    if (before.googleId === null) {
      tell(userId, {
        category: "security",
        type: "account.connected",
        params: { provider: "google" },
      });
    }
    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

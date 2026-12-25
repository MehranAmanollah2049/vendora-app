// Creates sessions and the tokens that belong to them (PRD §3.2).
import { Types, type ClientSession } from "mongoose";

import { authSettings } from "../../config/auth.js";
import { afterResponse } from "../../lib/after-response.js";
import { deviceLabel } from "../../lib/device-label.js";
import { UnauthorizedError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import {
  createCsrfToken,
  formatRefreshToken,
  parseRefreshToken,
  randomToken,
  safeEqual,
  sha256,
  signAccessToken,
} from "../../lib/tokens.js";
import { notify } from "../notifications/notification.service.js";
import type { SignInMethod } from "../notifications/notification.types.js";
import { User, type UserDocument } from "../users/user.model.js";
import type { IssuedTokens, SessionTokens } from "./auth.cookies.js";
import {
  isSessionLive,
  Session,
  type RevokedReason,
  type SessionDocument,
  type SessionFields,
} from "./session.model.js";

export type ClientInfo = { userAgent: string; ip: string };

/** Signs `user` in on one device and lets them know (PRD §4.19). */
export async function createSession(
  user: UserDocument,
  method: SignInMethod,
  client: ClientInfo,
  now = new Date(),
  /** The sign-in passed a check (a code or a passkey): it counts for
   * sensitive actions (`requireVerified`). */
  { verified = false } = {},
): Promise<IssuedTokens> {
  const settings = authSettings();
  const sessionId = new Types.ObjectId();
  const secret = randomToken();
  const absoluteExpiresAt = new Date(
    now.getTime() + settings.absoluteTtlSeconds * 1000,
  );
  const expiresAt = new Date(
    Math.min(
      now.getTime() + settings.refreshTtlSeconds * 1000,
      absoluteExpiresAt.getTime(),
    ),
  );
  const userAgent = client.userAgent.slice(0, 256);

  const session = await Session.create({
    _id: sessionId,
    userId: user._id,
    refreshTokenHash: sha256(secret),
    userAgent,
    ip: client.ip,
    deviceLabel: deviceLabel(userAgent),
    lastUsedAt: now,
    verifiedAt: verified ? now : null,
    expiresAt,
    absoluteExpiresAt,
  });
  // Signing up isn't news: that account was made by this very request.
  if (user.createdAt < now) {
    afterResponse("sign-in notification", () =>
      notify(user._id, {
        category: "security",
        type: "session.created",
        params: { method, device: session.deviceLabel },
        link: "/account/profile",
      }),
    );
  }

  return {
    ...(await sessionTokens(session)),
    refreshToken: formatRefreshToken(sessionId.toHexString(), secret),
  };
}

/** A new access token and CSRF token for a session, without touching its
 * refresh token. */
async function sessionTokens(session: SessionFields): Promise<SessionTokens> {
  const settings = authSettings();
  const id = session._id.toHexString();
  return {
    accessToken: await signAccessToken(
      { userId: session.userId.toHexString(), sessionId: id },
      settings.accessSecret,
      settings.accessTtlSeconds,
    ),
    csrfToken: issueCsrfToken(id),
    sessionExpiresAt: session.expiresAt,
  };
}

export function issueCsrfToken(sessionId: string): string {
  return createCsrfToken(sessionId, authSettings().csrfSecret);
}

/** How long an old refresh token still works after a rotation, so tabs
 * refreshing at the same time don't look like theft (PRD §5). */
export const ROTATION_GRACE_MS = 20_000;

export type RefreshResult =
  /** The refresh token was rotated: set every cookie. */
  | { kind: "rotated"; tokens: IssuedTokens }
  /** A parallel request already rotated it: the browser has the new refresh
   * cookie from that response, so only the access and CSRF cookies are set. */
  | { kind: "grace"; tokens: SessionTokens };

/**
 * Refresh with rotation and reuse detection (PRD §5). Throws a 401
 * `UnauthorizedError` for every failure; the caller clears the cookies.
 * `SESSION_REVOKED` means the session was revoked (now, on reuse, or
 * before); every other failure is `UNAUTHENTICATED`.
 */
export async function refreshSession(
  refreshToken: string | undefined,
  now = new Date(),
): Promise<RefreshResult> {
  const parsed = refreshToken ? parseRefreshToken(refreshToken) : undefined;
  if (!parsed) throw new UnauthorizedError("UNAUTHENTICATED");
  const presented = sha256(parsed.secret);

  let session = await Session.findById(parsed.sessionId);
  // At most two passes: a lost rotation race re-reads the session once and
  // then lands in the grace window.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!session) throw new UnauthorizedError("UNAUTHENTICATED");
    if (session.revokedAt) throw new UnauthorizedError("SESSION_REVOKED");
    if (!isSessionLive(session, now)) {
      throw new UnauthorizedError("UNAUTHENTICATED");
    }
    const user = await User.findById(session.userId);
    if (user?.status !== "active") {
      throw new UnauthorizedError("UNAUTHENTICATED");
    }

    if (safeEqual(presented, session.refreshTokenHash)) {
      const rotated = await rotate(session, presented, now);
      if (rotated) return { kind: "rotated", tokens: rotated };
      // Another request rotated it first: look again.
      session = await Session.findById(parsed.sessionId);
      continue;
    }

    if (
      session.previousTokenHash &&
      safeEqual(presented, session.previousTokenHash) &&
      session.rotatedAt &&
      now.getTime() - session.rotatedAt.getTime() < ROTATION_GRACE_MS
    ) {
      return { kind: "grace", tokens: await sessionTokens(session) };
    }

    // An old token outside the grace window: assume it was stolen.
    await revokeSession(session._id, "reuse_detected", now);
    logger.warn(
      { userId: user.id, sessionId: session.id },
      "refresh token reuse detected: session revoked",
    );
    throw new UnauthorizedError("SESSION_REVOKED");
  }
  throw new UnauthorizedError("UNAUTHENTICATED");
}

/**
 * Compare-and-swap rotation: it only succeeds while the session still holds
 * the presented token, so two refreshes can never both rotate. Returns
 * undefined when another request won.
 */
async function rotate(
  session: SessionDocument,
  presentedHash: string,
  now: Date,
): Promise<IssuedTokens | undefined> {
  const settings = authSettings();
  const secret = randomToken();
  const expiresAt = new Date(
    Math.min(
      now.getTime() + settings.refreshTtlSeconds * 1000,
      session.absoluteExpiresAt.getTime(),
    ),
  );
  const updated = await Session.findOneAndUpdate(
    { _id: session._id, refreshTokenHash: presentedHash, revokedAt: null },
    {
      $set: {
        refreshTokenHash: sha256(secret),
        previousTokenHash: presentedHash,
        rotatedAt: now,
        expiresAt,
        lastUsedAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) return undefined;
  return {
    ...(await sessionTokens(updated)),
    refreshToken: formatRefreshToken(updated._id.toHexString(), secret),
  };
}

/** Ends one Session: sign out, or a stolen refresh token. */
export async function revokeSession(
  id: Types.ObjectId,
  reason: RevokedReason,
  now = new Date(),
): Promise<void> {
  await Session.updateOne(
    { _id: id, revokedAt: null },
    { $set: { revokedAt: now, revokedReason: reason } },
  );
}

/** Ends every Session of a user, inside the caller's transaction. */
export async function revokeUserSessions(
  userId: Types.ObjectId,
  reason: RevokedReason,
  dbSession: ClientSession,
  now = new Date(),
): Promise<void> {
  await Session.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: now, revokedReason: reason } },
    { session: dbSession },
  );
}

/** The ways to pass the check changed (2FA on or off, a passkey added or
 * removed): a check passed before no longer counts, on any device (owner,
 * 2026-12-25). The next checked action asks again. */
export async function forgetChecks(userId: Types.ObjectId): Promise<void> {
  await Session.updateMany({ userId }, { $set: { verifiedAt: null } });
}

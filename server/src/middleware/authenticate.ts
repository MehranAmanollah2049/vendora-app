// Per-request authentication (PRD §5). The session and the user are read
// from the database every time, so sign-out, deactivation and role changes
// apply to the very next request.
import type { Request, RequestHandler } from "express";
import { isValidObjectId, trusted, type Types } from "mongoose";

import { authSettings, CSRF_HEADER } from "../config/auth.js";
import { CsrfError, UnauthorizedError } from "../lib/errors.js";
import { consume } from "../lib/rate-limit.js";
import {
  isCsrfTokenValid,
  safeEqual,
  verifyAccessToken,
} from "../lib/tokens.js";
import {
  clearAuthCookies,
  readAccessCookie,
  readCsrfCookie,
} from "../modules/auth/auth.cookies.js";
import { isSessionLive, Session } from "../modules/auth/session.model.js";
import { User } from "../modules/users/user.model.js";
import { isStateChanging } from "./check-origin.js";

/** Every authenticated request, counted here so no route can forget it. */
const PER_USER = { name: "user", limit: 300, windowSeconds: 60 };

/**
 * Signed double-submit check: the `X-CSRF-Token` header equals the
 * `csrf_token` cookie, and its HMAC is bound to this session.
 */
function assertCsrfToken(req: Request, sessionId: string): void {
  const header = req.get(CSRF_HEADER);
  const cookie = readCsrfCookie(req);
  if (
    !header ||
    !cookie ||
    !safeEqual(header, cookie) ||
    !isCsrfTokenValid(header, sessionId, authSettings().csrfSecret)
  ) {
    throw new CsrfError();
  }
}

export const authenticate: RequestHandler = async (req, res, next) => {
  const token = readAccessCookie(req);
  // The browser drops the access cookie when it expires, so a missing one
  // means "refresh and retry", exactly like an expired token.
  if (!token) throw new UnauthorizedError("TOKEN_EXPIRED", "Session expired");

  const result = await verifyAccessToken(token, authSettings().accessSecret);
  if (!result.ok && result.reason === "expired") {
    throw new UnauthorizedError("TOKEN_EXPIRED", "Session expired");
  }

  // From here on every failure is final: clear the cookies so the client's
  // optimistic redirects can't loop between /login and the app.
  const reject = (code: "UNAUTHENTICATED" | "SESSION_REVOKED") => {
    clearAuthCookies(res);
    return new UnauthorizedError(code);
  };
  if (!result.ok) throw reject("UNAUTHENTICATED");

  const { userId, sessionId } = result.claims;
  if (!isValidObjectId(sessionId) || !isValidObjectId(userId)) {
    throw reject("UNAUTHENTICATED");
  }
  const session = await Session.findById(sessionId);
  if (!session || !session.userId.equals(userId) || !isSessionLive(session)) {
    throw reject("SESSION_REVOKED");
  }
  const user = await User.findById(userId);
  if (user?.status !== "active") throw reject("SESSION_REVOKED");

  if (isStateChanging(req)) assertCsrfToken(req, sessionId);
  await consume(PER_USER, userId);
  await touchSession(session._id);

  req.auth = { user, session };
  next();
};

/** How often a session's "last active" moves: once a minute is enough for
 * "Last active 6 min" in Profile, without a write per request. */
const TOUCH_MS = 60_000;

/** Records that this device was just used (conditional, so most requests
 * write nothing). */
async function touchSession(id: Types.ObjectId): Promise<void> {
  const now = new Date();
  await Session.updateOne(
    {
      _id: id,
      lastUsedAt: trusted({ $lt: new Date(now.getTime() - TOUCH_MS) }),
    },
    { $set: { lastUsedAt: now } },
  );
}

/** The signed-in user and session, for handlers behind `authenticate`. */
export function authOf(req: Request) {
  if (!req.auth) throw new UnauthorizedError("UNAUTHENTICATED");
  return req.auth;
}

// Sign in with Google (PRD §5): Authorization Code + PKCE, with `state` and
// `nonce`. No Sign-in code: Google has already verified the person and the
// email.
import { Types } from "mongoose";

import { isDuplicateKeyError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { randomToken, safeEqual } from "../../lib/tokens.js";
import { User, type UserDocument } from "../users/user.model.js";
import { connectGoogle } from "./account.service.js";
import type { GoogleCallbackQuery } from "./auth.schemas.js";
import {
  exchangeGoogleCode,
  GoogleAuthError,
  googleAuthorizeUrl,
  type GoogleIdentity,
} from "./google.client.js";
import { OAUTH_COOKIE_TTL_SECONDS, type OAuthState } from "./oauth-cookie.js";
import { finishSignIn, type SignInStep } from "./code-challenge.service.js";
import type { ClientInfo } from "./session.service.js";

/**
 * Where to land after signing in: a path on the app itself. Anything that
 * could leave the site (`//host`, `/\host`, a full URL) or carries control
 * characters falls back to the storefront, so the flow is no open redirect.
 */
export function safeReturnTo(value: unknown): string {
  return typeof value === "string" &&
    value.length <= 2048 &&
    // eslint-disable-next-line no-control-regex
    /^\/(?![/\\])[^\\\u0000-\u001f\u007f]*$/.test(value)
    ? value
    : "/";
}

/** Step 1: fresh `state`, `nonce` and PKCE verifier, and Google's URL.
 * With `linkUserId` the callback connects Google to that account instead of
 * signing in. */
export function startGoogleSignIn(
  returnTo: unknown,
  locale: Locale,
  linkUserId?: string,
  now = Date.now(),
): { url: string; state: OAuthState } {
  const state: OAuthState = {
    state: randomToken(),
    nonce: randomToken(),
    codeVerifier: randomToken(),
    returnTo: safeReturnTo(returnTo),
    locale,
    expiresAt: now + OAUTH_COOKIE_TTL_SECONDS * 1000,
    ...(linkUserId && { linkUserId }),
  };
  return { url: googleAuthorizeUrl(state), state };
}

/**
 * Step 2, the callback: checks `state`, trades the code for the identity
 * Google vouches for, resolves the account and creates its Session. Any
 * failure is a GoogleAuthError, which the controller turns into the login
 * page's generic error.
 */
export async function completeGoogleSignIn(
  query: GoogleCallbackQuery,
  stored: OAuthState | undefined,
  client: ClientInfo,
  now = new Date(),
): Promise<SignInStep> {
  const identity = await googleIdentity(query, stored);
  const user = await resolveAccount(identity, stored!.locale, now);
  return finishSignIn(user, "google", client, now);
}

/** The callback in connect mode: links Google to the signed-in account. */
export async function completeGoogleLink(
  query: GoogleCallbackQuery,
  stored: OAuthState & { linkUserId: string },
): Promise<void> {
  const { googleId } = await googleIdentity(query, stored);
  if (!(await connectGoogle(new Types.ObjectId(stored.linkUserId), googleId))) {
    throw new GoogleAuthError("google account linked to another account");
  }
}

/** Checks `state` and trades the code for the identity Google vouches for. */
async function googleIdentity(
  query: GoogleCallbackQuery,
  stored: OAuthState | undefined,
): Promise<GoogleIdentity> {
  if (!stored) throw new GoogleAuthError("missing or expired oauth cookie");
  if (query.error) throw new GoogleAuthError(`google error: ${query.error}`);
  if (!query.state || !safeEqual(query.state, stored.state)) {
    throw new GoogleAuthError("state mismatch");
  }
  if (!query.code) throw new GoogleAuthError("no code");

  return exchangeGoogleCode({
    code: query.code,
    codeVerifier: stored.codeVerifier,
    nonce: stored.nonce,
  });
}

/**
 * By `googleId`, else by email (linking it), else a new `user`. A concurrent
 * first sign-in for the same email or Google account trips a unique index;
 * the second pass then finds the account it made.
 */
async function resolveAccount(
  identity: GoogleIdentity,
  locale: Locale,
  now: Date,
): Promise<UserDocument> {
  try {
    return await resolveOnce(identity, locale, now);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    return resolveOnce(identity, locale, now);
  }
}

async function resolveOnce(
  { googleId, email, name }: GoogleIdentity,
  locale: Locale,
  now: Date,
): Promise<UserDocument> {
  const existing =
    (await User.findOne({ googleId })) ?? (await User.findOne({ email }));
  if (!existing) {
    return User.create({
      name: displayName(name, email),
      email,
      googleId,
      emailVerifiedAt: now,
      lastLoginAt: now,
      locale,
    });
  }
  if (existing.googleId !== null && existing.googleId !== googleId) {
    throw new GoogleAuthError("account linked to another Google account");
  }
  // Conditional, so an account deactivated or linked meanwhile is refused.
  const user = await User.findOneAndUpdate(
    { _id: existing._id, status: "active", googleId: existing.googleId },
    {
      $set: {
        googleId,
        emailVerifiedAt: existing.emailVerifiedAt ?? now,
        lastLoginAt: now,
        locale,
      },
    },
    { returnDocument: "after" },
  );
  if (!user) throw new GoogleAuthError("account can't sign in");
  return user;
}

/** Google's display name, else the email's local part (PRD §3.1: 2–80). */
function displayName(name: string | null, email: string): string {
  const fromGoogle = name?.trim() ?? "";
  if (fromGoogle.length >= 2) return fromGoogle.slice(0, 80);
  const local = email.split("@")[0] ?? "";
  return local.length >= 2 ? local.slice(0, 80) : "Google user";
}

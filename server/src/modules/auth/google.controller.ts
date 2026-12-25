// Google sign-in (PRD §5). These are page navigations, not fetch calls:
// every answer is a redirect, and every failure lands on
// `/login?error=oauth_failed` with the reason only in the logs.
import type { ErrorRequestHandler, RequestHandler } from "express";

import { RateLimitError } from "../../lib/errors.js";
import { localePath } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { setAuthCookies, setChallengeCookie } from "./auth.cookies.js";
import { CODE_RULES } from "./code-challenge.model.js";
import {
  assertVerified,
  VerificationRequiredError,
} from "./step-up.service.js";
import { clientInfoOf } from "./auth.controller.js";
import { googleCallbackQuery, googleStartQuery } from "./auth.schemas.js";
import { GoogleAuthError } from "./google.client.js";
import { authOf } from "../../middleware/authenticate.js";
import {
  completeGoogleLink,
  completeGoogleSignIn,
  startGoogleSignIn,
} from "./google.service.js";
import {
  clearOAuthCookie,
  readOAuthState,
  setOAuthCookie,
} from "./oauth-cookie.js";

/** `GET /auth/google?returnTo=&locale=`: sets `oauth_google`, then 302 to
 * Google. */
export const googleStartController: RequestHandler = (req, res) => {
  const { returnTo, locale } = googleStartQuery.parse(req.query);
  const { url, state } = startGoogleSignIn(returnTo, locale);
  setOAuthCookie(res, state);
  res.redirect(302, url);
};

/** `GET /auth/google/link?locale=` (signed in): the same trip to Google,
 * which connects the account it picks to this one. Not CSRF-checked: a
 * forged start can only open Google's chooser, and what is picked is linked
 * to the person's own account. */
export const googleLinkStartController: RequestHandler = async (req, res) => {
  const { locale } = googleStartQuery.parse(req.query);
  // A profile change: without a recent check, back to the profile, which
  // asks for it (`?google=verify`) and starts again.
  const { user, session } = authOf(req);
  try {
    await assertVerified(user, session);
  } catch (error) {
    if (!(error instanceof VerificationRequiredError)) throw error;
    res.redirect(302, localePath(locale, `${PROFILE}?google=verify`));
    return;
  }
  const { url, state } = startGoogleSignIn(
    PROFILE,
    locale,
    authOf(req).user.id,
  );
  setOAuthCookie(res, state);
  res.redirect(302, url);
};

const PROFILE = "/account/profile";

/** `GET /auth/google/callback`: session cookies, then 302 to `returnTo`;
 * with two-factor sign-in on, the challenge cookie and 302 to
 * `/sign-in-code` instead. In
 * connect mode, back to the profile with `?google=connected`. */
export const googleCallbackController: RequestHandler = async (req, res) => {
  const query = googleCallbackQuery.safeParse(req.query);
  if (!query.success) throw new GoogleAuthError("malformed callback query");
  const stored = readOAuthState(req);
  if (stored?.linkUserId) {
    await completeGoogleLink(query.data, {
      ...stored,
      linkUserId: stored.linkUserId,
    });
    clearOAuthCookie(res);
    res.redirect(302, localePath(stored.locale, `${PROFILE}?google=connected`));
    return;
  }
  const step = await completeGoogleSignIn(
    query.data,
    stored,
    clientInfoOf(req),
  );
  clearOAuthCookie(res);
  if ("tokens" in step) {
    setAuthCookies(res, step.tokens);
    res.redirect(302, localePath(stored!.locale, stored!.returnTo));
    return;
  }
  // Two-factor sign-in is on: the app-code step, then `returnTo`.
  setChallengeCookie(res, step.challengeId, CODE_RULES.challengeTtlSeconds);
  const next = new URLSearchParams({ returnTo: stored!.returnTo });
  res.redirect(
    302,
    localePath(stored!.locale, `/sign-in-code?${next.toString()}`),
  );
};

/** Turns any failure on the Google routes (rate limit included) into the
 * login page's generic error, instead of a JSON body on a page. */
export const googleErrorRedirect: ErrorRequestHandler = (
  err: unknown,
  req,
  res,
  _next,
) => {
  if (err instanceof GoogleAuthError || err instanceof RateLimitError) {
    logger.warn(
      { requestId: req.id, reason: err.message },
      "google sign-in failed",
    );
  } else {
    logger.error({ requestId: req.id, err }, "google sign-in failed");
  }
  // Back to where they left: same language, still on the way to `returnTo`.
  const stored = readOAuthState(req);
  if (stored?.linkUserId) {
    clearOAuthCookie(res);
    res.redirect(302, localePath(stored.locale, `${PROFILE}?google=failed`));
    return;
  }
  const query = new URLSearchParams({ error: "oauth_failed" });
  if (stored && stored.returnTo !== "/") query.set("returnTo", stored.returnTo);
  clearOAuthCookie(res);
  res.redirect(
    302,
    localePath(stored?.locale ?? "en", `/login?${query.toString()}`),
  );
};

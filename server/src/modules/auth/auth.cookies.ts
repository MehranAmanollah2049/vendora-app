// Writes and clears the auth cookies with the names and flags of PRD §5.
// Tokens only ever travel in these cookies, never in JSON bodies.
import type { CookieOptions, Request, Response } from "express";

import { authSettings } from "../../config/auth.js";

function base(): CookieOptions {
  return { secure: authSettings().secureCookies };
}

function accessOptions(): CookieOptions {
  return { ...base(), httpOnly: true, sameSite: "lax", path: "/" };
}

function refreshOptions(): CookieOptions {
  return {
    ...base(),
    httpOnly: true,
    sameSite: "strict",
    path: authSettings().refreshCookiePath,
  };
}

function csrfOptions(): CookieOptions {
  // Readable by the client's JS, which echoes it in X-CSRF-Token.
  return { ...base(), httpOnly: false, sameSite: "lax", path: "/" };
}

function challengeOptions(): CookieOptions {
  // Only the auth endpoints read it, and JS never sees it (PRD §5).
  return {
    ...base(),
    httpOnly: true,
    sameSite: "strict",
    path: authSettings().refreshCookiePath,
  };
}

/** The `code_challenge` cookie: the raw challenge id, for 30 minutes. */
export function setChallengeCookie(
  res: Response,
  challengeId: string,
  maxAgeSeconds: number,
): void {
  res.cookie(authSettings().cookies.challenge, challengeId, {
    ...challengeOptions(),
    maxAge: maxAgeSeconds * 1000,
  });
}

export function clearChallengeCookie(res: Response): void {
  res.clearCookie(authSettings().cookies.challenge, challengeOptions());
}

/** The tokens that can be reissued without rotating the refresh token. */
export type SessionTokens = {
  accessToken: string;
  csrfToken: string;
  /** When the session's sliding expiry ends: the refresh and CSRF cookies
   * live exactly as long. */
  sessionExpiresAt: Date;
};

export type IssuedTokens = SessionTokens & { refreshToken: string };

export function setAuthCookies(res: Response, tokens: IssuedTokens): void {
  setSessionCookies(res, tokens);
  res.cookie(authSettings().cookies.refresh, tokens.refreshToken, {
    ...refreshOptions(),
    expires: tokens.sessionExpiresAt,
  });
}

/** Sets the access and CSRF cookies, leaving the refresh cookie alone. */
export function setSessionCookies(res: Response, tokens: SessionTokens): void {
  const { cookies, accessTtlSeconds } = authSettings();
  res.cookie(cookies.access, tokens.accessToken, {
    ...accessOptions(),
    maxAge: accessTtlSeconds * 1000,
  });
  setCsrfCookie(res, tokens.csrfToken, tokens.sessionExpiresAt);
}

export function setCsrfCookie(
  res: Response,
  token: string,
  expires: Date,
): void {
  res.cookie(authSettings().cookies.csrf, token, { ...csrfOptions(), expires });
}

/** Removes every auth cookie, so a dead session can't loop the client
 * between /login and the app (PRD §5). */
export function clearAuthCookies(res: Response): void {
  const { cookies } = authSettings();
  res.clearCookie(cookies.access, accessOptions());
  res.clearCookie(cookies.refresh, refreshOptions());
  res.clearCookie(cookies.csrf, csrfOptions());
}

function readCookie(req: Request, name: string): string | undefined {
  const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[
    name
  ];
  return typeof value === "string" && value !== "" ? value : undefined;
}

export function readAccessCookie(req: Request): string | undefined {
  return readCookie(req, authSettings().cookies.access);
}

export function readRefreshCookie(req: Request): string | undefined {
  return readCookie(req, authSettings().cookies.refresh);
}

export function readCsrfCookie(req: Request): string | undefined {
  return readCookie(req, authSettings().cookies.csrf);
}

export function readChallengeCookie(req: Request): string | undefined {
  return readCookie(req, authSettings().cookies.challenge);
}

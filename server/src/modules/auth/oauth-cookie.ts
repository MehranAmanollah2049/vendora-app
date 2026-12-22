// The `oauth_google` cookie (PRD §5): what the callback needs to finish the
// flow, HMAC-signed with OAUTH_COOKIE_SECRET so the browser can hold it but
// not change it. It lives 10 minutes and only travels to the Google routes.
import { createHmac } from "node:crypto";

import type { CookieOptions, Request, Response } from "express";
import { z } from "zod";

import { API_BASE_PATH } from "../../config/api.js";
import { authSettings } from "../../config/auth.js";
import { LOCALES } from "../../lib/locale.js";
import { safeEqual } from "../../lib/tokens.js";

const OAUTH_COOKIE = "oauth_google";
export const OAUTH_COOKIE_TTL_SECONDS = 10 * 60;

const oauthState = z.object({
  state: z.string(),
  nonce: z.string(),
  codeVerifier: z.string(),
  returnTo: z.string(),
  /** The language of the page the person left. */
  locale: z.enum(LOCALES),
  /** Epoch milliseconds; checked as well as the cookie's own Max-Age. */
  expiresAt: z.number(),
  /** Connect mode (Profile): the signed-in user Google gets linked to. */
  linkUserId: z.string().optional(),
});

export type OAuthState = z.infer<typeof oauthState>;

function options(): CookieOptions {
  return {
    secure: authSettings().secureCookies,
    httpOnly: true,
    // Lax, not Strict: the callback is a top-level navigation from Google.
    sameSite: "lax",
    path: `${API_BASE_PATH}/auth/google`,
  };
}

function sign(payload: string): string {
  return createHmac("sha256", authSettings().oauthSecret)
    .update(`oauth_google:${payload}`)
    .digest("base64url");
}

export function setOAuthCookie(res: Response, value: OAuthState): void {
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  res.cookie(OAUTH_COOKIE, `${payload}.${sign(payload)}`, {
    ...options(),
    maxAge: OAUTH_COOKIE_TTL_SECONDS * 1000,
  });
}

export function clearOAuthCookie(res: Response): void {
  res.clearCookie(OAUTH_COOKIE, options());
}

/** The state, if the signature is right and it hasn't expired. */
export function readOAuthState(
  req: Request,
  now = Date.now(),
): OAuthState | undefined {
  const raw: unknown = (req.cookies as Record<string, unknown> | undefined)?.[
    OAUTH_COOKIE
  ];
  if (typeof raw !== "string") return undefined;
  const [payload, signature, ...rest] = raw.split(".");
  if (!payload || !signature || rest.length > 0) return undefined;
  // Only our own JSON passes the signature, so parsing it can't throw.
  if (!safeEqual(signature, sign(payload))) return undefined;
  const { data } = oauthState.safeParse(
    JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
  );
  return data && data.expiresAt > now ? data : undefined;
}

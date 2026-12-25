// Fixed auth settings (PRD §5): they never vary between environments, so
// they are constants rather than variables. Secrets come from env.
import { API_BASE_PATH } from "./api.js";
import { getEnv } from "./env.js";

/** JWT `iss` and `aud`: a token minted elsewhere is rejected. */
export const JWT_ISSUER = "vendora-api";
export const JWT_AUDIENCE = "vendora-app";

/** The header the client echoes the `csrf_token` cookie in. */
export const CSRF_HEADER = "x-csrf-token";

const DAY_SECONDS = 24 * 60 * 60;

/** Cookie names. Over plain http (local dev) the `__Host-`/`__Secure-`
 * prefixes are dropped, because browsers only accept them with `Secure`. */
export function cookieNames(secure: boolean) {
  return {
    access: secure ? "__Host-access_token" : "access_token",
    refresh: secure ? "__Secure-refresh_token" : "refresh_token",
    csrf: "csrf_token",
    /** The pending Sign-in code challenge; host-only and Strict, so it
     * never needs a prefix to be safe. */
    challenge: "code_challenge",
  } as const;
}

function buildAuthSettings() {
  const env = getEnv();
  return {
    accessSecret: new Uint8Array(Buffer.from(env.JWT_SECRET, "base64")),
    csrfSecret: Buffer.from(env.CSRF_SECRET, "base64"),
    oauthSecret: Buffer.from(env.OAUTH_COOKIE_SECRET, "base64"),
    codeSecret: Buffer.from(env.CODE_HMAC_SECRET, "base64"),
    /** AES-256 takes exactly 32 bytes. */
    totpKey: Buffer.from(env.TOTP_ENCRYPTION_KEY, "base64").subarray(0, 32),
    webauthn: {
      rpId: env.WEBAUTHN_RP_ID ?? new URL(env.APP_URL).hostname,
      origin: env.WEBAUTHN_ORIGIN ?? new URL(env.APP_URL).origin,
    },
    accessTtlSeconds: 15 * 60,
    refreshTtlSeconds: 7 * DAY_SECONDS,
    absoluteTtlSeconds: 30 * DAY_SECONDS,
    secureCookies: env.COOKIE_SECURE,
    cookies: cookieNames(env.COOKIE_SECURE),
    /** The refresh and challenge cookies are only sent to the auth
     * endpoints. */
    refreshCookiePath: `${API_BASE_PATH}/auth`,
  };
}

let cached: ReturnType<typeof buildAuthSettings> | undefined;

/** Auth settings derived from the validated env, built once per process. */
export function authSettings() {
  cached ??= buildAuthSettings();
  return cached;
}

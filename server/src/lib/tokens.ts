// Random tokens, hashing and timing-safe comparison (PRD §5).
// Nothing here touches HTTP or the database.
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import { errors, jwtVerify, SignJWT } from "jose";

import { JWT_AUDIENCE, JWT_ISSUER } from "../config/auth.js";

/** 32 random bytes, base64url. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex: how refresh secrets are stored. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Constant-time string comparison; different lengths are simply unequal. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// ---- Access token (JWT, HS256) ------------------------------------------

export type AccessClaims = { userId: string; sessionId: string };

export type AccessResult =
  | { ok: true; claims: AccessClaims }
  | { ok: false; reason: "expired" | "invalid" };

export function signAccessToken(
  claims: AccessClaims,
  secret: Uint8Array,
  ttlSeconds: number,
): Promise<string> {
  // No role in the token: it is read from the database on every request.
  return new SignJWT({ sid: claims.sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secret);
}

export async function verifyAccessToken(
  token: string,
  secret: Uint8Array,
): Promise<AccessResult> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
      return { ok: false, reason: "invalid" };
    }
    return {
      ok: true,
      claims: { userId: payload.sub, sessionId: payload.sid },
    };
  } catch (error) {
    if (error instanceof errors.JWTExpired)
      return { ok: false, reason: "expired" };
    return { ok: false, reason: "invalid" };
  }
}

// ---- Refresh token: `<sessionId>.<secret>` ------------------------------

export function formatRefreshToken(sessionId: string, secret: string): string {
  return `${sessionId}.${secret}`;
}

export function parseRefreshToken(
  token: string,
): { sessionId: string; secret: string } | undefined {
  const match = /^([0-9a-f]{24})\.([A-Za-z0-9_-]{43})$/.exec(token);
  return match ? { sessionId: match[1]!, secret: match[2]! } : undefined;
}

// ---- CSRF token: `<random>.<HMAC(sessionId, random)>` --------------------

function csrfSignature(
  sessionId: string,
  nonce: string,
  secret: Buffer,
): string {
  return createHmac("sha256", secret)
    .update(`${sessionId}.${nonce}`)
    .digest("base64url");
}

export function createCsrfToken(sessionId: string, secret: Buffer): string {
  const nonce = randomToken();
  return `${nonce}.${csrfSignature(sessionId, nonce, secret)}`;
}

/** True when the token was issued for this session with this secret. */
export function isCsrfTokenValid(
  token: string,
  sessionId: string,
  secret: Buffer,
): boolean {
  const [nonce, signature, ...rest] = token.split(".");
  if (!nonce || !signature || rest.length > 0) return false;
  return safeEqual(signature, csrfSignature(sessionId, nonce, secret));
}

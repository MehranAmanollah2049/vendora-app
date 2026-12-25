// Authenticator-app codes (RFC 6238, the defaults every app uses: SHA-1,
// 6 digits, 30 s steps). Nothing here touches HTTP or the database.
import { createHmac, randomBytes } from "node:crypto";

import { safeEqual } from "./tokens.js";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;

/** RFC 4648 base32 without padding, the form authenticator apps take. */
export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error("not base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new 160-bit secret, in base32. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** The 30-second step `now` falls in. */
export function totpStep(now: Date): number {
  return Math.floor(now.getTime() / 1000 / STEP_SECONDS);
}

/** The 6-digit code of one step (RFC 4226 dynamic truncation). */
export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32Decode(secret))
    .update(counter)
    .digest();
  const offset = hmac[hmac.length - 1]! & 15;
  const number = hmac.readUInt32BE(offset) & 0x7fffffff;
  return (number % 1_000_000).toString().padStart(6, "0");
}

/** The step `code` belongs to, one step either side of now allowed for a
 * slow typist or a phone clock a little off; null when it matches none. */
export function matchTotp(
  secret: string,
  code: string,
  now: Date,
): number | null {
  const current = totpStep(now);
  for (const step of [current - 1, current, current + 1]) {
    if (safeEqual(totpCode(secret, step), code)) return step;
  }
  return null;
}

/** The `otpauth://` link the setup QR code holds. */
export function otpauthUri(secret: string, account: string): string {
  const issuer = "Vendora";
  const label = encodeURIComponent(`${issuer}:${account}`);
  // SHA-1, 6 digits and 30 seconds are every app's defaults: left out, the
  // link is shorter and its QR code less dense.
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}`;
}

// Sign-in codes (PRD §5): 6 random digits, stored only as an HMAC with
// CODE_HMAC_SECRET, compared in constant time. Nothing here touches HTTP or
// the database.
import { createHmac, randomInt } from "node:crypto";

import { safeEqual } from "./tokens.js";

export const CODE_LENGTH = 6;

/** 6 uniformly random digits, leading zeros kept ("004217"). */
export function generateCode(): string {
  return randomInt(0, 10 ** CODE_LENGTH)
    .toString()
    .padStart(CODE_LENGTH, "0");
}

/** HMAC-SHA256 hex of a code. Without the secret, a leaked hash can't be
 * brute-forced through the 10^6 possible codes. */
export function hashCode(code: string, secret: Buffer): string {
  return createHmac("sha256", secret).update(code).digest("hex");
}

/** Whether `code` is the one behind `codeHash`, in constant time. */
export function codeMatches(
  code: string,
  codeHash: string,
  secret: Buffer,
): boolean {
  return safeEqual(hashCode(code, secret), codeHash);
}

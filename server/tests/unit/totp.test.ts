import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import { openSecret, sealSecret } from "../../src/lib/secret-box.js";
import {
  base32Decode,
  base32Encode,
  matchTotp,
  otpauthUri,
  totpCode,
  totpStep,
} from "../../src/lib/totp.js";

// RFC 6238 appendix B, SHA-1: the key is "12345678901234567890".
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP", () => {
  it("matches the RFC 6238 test vectors (last 6 digits)", () => {
    const vectors: [number, string][] = [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
    ];
    for (const [seconds, code] of vectors) {
      expect(totpCode(RFC_SECRET, totpStep(new Date(seconds * 1000)))).toBe(
        code,
      );
    }
  });

  it("round-trips base32", () => {
    const bytes = randomBytes(20);
    expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
    expect(RFC_SECRET).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });

  it("accepts one step either side, not two", () => {
    const now = new Date(1_700_000_000_000);
    const step = totpStep(now);
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), now)).toBe(
      step - 1,
    );
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step + 1), now)).toBe(
      step + 1,
    );
    expect(
      matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 2), now),
    ).toBeNull();
  });

  it("builds the otpauth link", () => {
    expect(otpauthUri("ABC", "a@b.co")).toBe(
      "otpauth://totp/Vendora%3Aa%40b.co?secret=ABC&issuer=Vendora&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("secret box", () => {
  it("opens only with its key and untouched", () => {
    const key = randomBytes(32);
    const sealed = sealSecret("JBSWY3DP", key);
    expect(sealed).not.toContain("JBSWY3DP");
    expect(openSecret(sealed, key)).toBe("JBSWY3DP");
    expect(() => openSecret(sealed, randomBytes(32))).toThrow();
    const [iv, tag, data] = sealed.split(".");
    expect(() =>
      openSecret([iv, tag, `A${data!.slice(1)}`].join("."), key),
    ).toThrow();
  });
});

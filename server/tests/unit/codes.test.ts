import { describe, expect, it } from "vitest";

import { codeMatches, generateCode, hashCode } from "../../src/lib/codes.js";

const secret = Buffer.alloc(64, 7);

describe("Sign-in codes", () => {
  it("are 6 digits, leading zeros kept", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("match only their own HMAC, and only with the same secret", () => {
    const hash = hashCode("004217", secret);
    expect(hash).not.toContain("004217");
    expect(codeMatches("004217", hash, secret)).toBe(true);
    expect(codeMatches("004218", hash, secret)).toBe(false);
    expect(codeMatches("004217", hash, Buffer.alloc(64, 8))).toBe(false);
  });
});

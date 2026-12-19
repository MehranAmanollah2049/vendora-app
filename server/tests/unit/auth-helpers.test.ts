import { describe, expect, it } from "vitest";

import { cookieNames } from "../../src/config/auth.js";
import { deviceLabel } from "../../src/lib/device-label.js";
import {
  createCsrfToken,
  isCsrfTokenValid,
  parseRefreshToken,
  safeEqual,
} from "../../src/lib/tokens.js";

describe("tokens", () => {
  const secret = Buffer.alloc(32, 7);
  const sid = "65f1c0ffee0000000000beef";

  it("binds a CSRF token to its session and secret", () => {
    const token = createCsrfToken(sid, secret);
    expect(isCsrfTokenValid(token, sid, secret)).toBe(true);
    expect(isCsrfTokenValid(token, "65f1c0ffee0000000000dead", secret)).toBe(
      false,
    );
    expect(isCsrfTokenValid(token, sid, Buffer.alloc(32, 8))).toBe(false);
    expect(isCsrfTokenValid(`${token}.x`, sid, secret)).toBe(false);
    expect(isCsrfTokenValid("", sid, secret)).toBe(false);
  });

  it("parses only well-formed refresh tokens", () => {
    const secretPart = "a".repeat(43);
    expect(parseRefreshToken(`${sid}.${secretPart}`)).toEqual({
      sessionId: sid,
      secret: secretPart,
    });
    expect(parseRefreshToken(`${sid}.short`)).toBeUndefined();
    expect(parseRefreshToken(`{"$ne":1}.${secretPart}`)).toBeUndefined();
  });

  it("compares strings of different lengths safely", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("cookie names", () => {
  it("uses the __Host-/__Secure- prefixes only with Secure cookies", () => {
    expect(cookieNames(true)).toEqual({
      access: "__Host-access_token",
      refresh: "__Secure-refresh_token",
      csrf: "csrf_token",
      challenge: "code_challenge",
    });
    expect(cookieNames(false)).toEqual({
      access: "access_token",
      refresh: "refresh_token",
      csrf: "csrf_token",
      challenge: "code_challenge",
    });
  });
});

describe("helpers", () => {
  it.each([
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36",
      "Chrome on Windows",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
      "Safari on macOS",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/140.0 Mobile Safari/604.1",
      "Chrome on iOS",
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0",
      "Firefox on Linux",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0",
      "Edge on Windows",
    ],
    ["curl/8.0", "Unknown device"],
  ])("labels %s", (ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
  });
});

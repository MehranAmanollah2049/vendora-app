import { afterEach, describe, expect, it, vi } from "vitest";

import { appUrl } from "./app-url";
import { formatDate, formatDateTime } from "./dates";
import { formatMoney, moneyText, parseMoney } from "./money";
import { formatNumber, toAsciiDigits } from "./numbers";

describe("numbers", () => {
  it("shows each locale's digits", () => {
    expect(formatNumber(1234, "en")).toBe("1,234");
    expect(formatNumber(1234, "fa")).toMatch(/^۱.?۲۳۴$/);
    expect(formatNumber(1234, "ar")).toMatch(/^۱.?۲۳۴$/);
    expect(formatNumber(1234, "ckb")).toMatch(/^۱.?۲۳۴$/);
  });

  it("reads any digit set as ASCII", () => {
    expect(toAsciiDigits("۱۲۳٫۵")).toBe("123.5");
    expect(toAsciiDigits("١٢٬٣٤٥")).toBe("12,345");
    expect(toAsciiDigits("42")).toBe("42");
  });
});

describe("money", () => {
  it("formats cents as USD in the locale", () => {
    expect(formatMoney(1250, "en")).toBe("$12.50");
    expect(formatMoney(1250, "fa")).toContain("۱۲٫۵۰");
    expect(formatMoney(1250, "ar")).toContain("۱۲٫۵۰");
  });

  it("parses typed amounts in any digit set, without float rounding", () => {
    expect(parseMoney("12.50")).toBe(1250);
    expect(parseMoney("$1,234.5")).toBe(123450);
    expect(parseMoney("۱۲٫۵")).toBe(1250);
    expect(parseMoney("١٩٫٩٩")).toBe(1999);
    expect(parseMoney(".5")).toBe(50);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("1.234")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
  });

  it("turns cents back into field text", () => {
    expect(moneyText(1205)).toBe("12.05");
    expect(moneyText(null)).toBe("");
  });
});

describe("dates", () => {
  // 1 Farvardin 1403, Nowruz.
  const nowruz = "2024-03-20T12:00:00Z";

  it("uses Solar Hijri in fa and Gregorian elsewhere", () => {
    expect(formatDate(nowruz, "en", "UTC")).toBe("Mar 20, 2024");
    const fa = formatDate(nowruz, "fa", "UTC");
    expect(fa).toContain("فروردین");
    expect(fa).toContain("۱۴۰۳");
    expect(formatDate(nowruz, "ar", "UTC")).toContain("۲۰۲۴");
  });

  it("shows a 24-hour time", () => {
    expect(formatDateTime("2024-03-20T14:05:00Z", "en", "UTC")).toBe(
      "Mar 20, 2024, 14:05",
    );
  });
});

describe("appUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("builds links on NEXT_PUBLIC_APP_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://shop.example");
    expect(appUrl("/stores/acme")).toBe("https://shop.example/stores/acme");
  });

  it("fails loudly when it is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    expect(() => appUrl()).toThrow(/NEXT_PUBLIC_APP_URL/);
  });
});

it("writes a Kurdish price as the Arabic one", () => {
  expect(formatMoney(6999, "ckb")).toBe(formatMoney(6999, "ar"));
  expect(formatMoney(6999, "ckb")).toContain("۶۹٫۹۹");
});

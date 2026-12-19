import { describe, expect, it } from "vitest";

import { safeReturnTo, withReturnTo } from "./return-to";

describe("safeReturnTo", () => {
  it.each([
    ["/products", "/products"],
    ["/products?page=2&sort=-price", "/products?page=2&sort=-price"],
    ["/fa/cart?x=1", "/cart?x=1"],
    ["/ckb", "/"],
    ["/fashion", "/fashion"],
  ])("follows the relative path %s", (value, expected) => {
    expect(safeReturnTo(value)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "products",
    "//evil.com",
    "/fa//evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/\\evil.com",
    "/fa/\\evil.com",
    "/\tevil",
    "/login",
    "/fa/login?returnTo=/x",
    "/sign-in-code?returnTo=/x",
  ])("falls back to the home page for %s", (value) => {
    expect(safeReturnTo(value)).toBe("/");
  });

  it("carries the path along, encoded", () => {
    expect(withReturnTo("/login", "/cart?a=1&b=2")).toBe(
      "/login?returnTo=%2Fcart%3Fa%3D1%26b%3D2",
    );
    expect(withReturnTo("/login", "/")).toBe("/login");
  });
});

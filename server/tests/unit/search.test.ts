import { describe, expect, it } from "vitest";

import { normalizeSearch, searchTextOf } from "../../src/lib/search.js";

describe("normalizeSearch", () => {
  it("lowercases, drops accents and punctuation", () => {
    expect(normalizeSearch("L'Oréal  Paris, Revitalift!")).toBe(
      "l oreal paris revitalift",
    );
  });

  it("unifies Arabic and Persian letters and digits", () => {
    expect(normalizeSearch("كتاب")).toBe(normalizeSearch("کتاب"));
    expect(normalizeSearch("علي")).toBe(normalizeSearch("علی"));
    expect(normalizeSearch("آيفون ١٧ ۱۷")).toBe("ایفون 17 17");
  });

  it("keeps each token once", () => {
    expect(searchTextOf(["Apple iPhone", "apple watch"])).toBe(
      "apple iphone watch",
    );
  });
});

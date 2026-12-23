import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import ar from "~/messages/ar.json";
import ckb from "~/messages/ckb.json";
import en from "~/messages/en.json";
import fa from "~/messages/fa.json";

// The server sends dollars and the end as ms (PRD §4.14.1).
const params = {
  store: "TechHub",
  code: "SHOP15",
  type: "fixed",
  value: 25,
  min: 50,
  ends: Date.parse("2026-12-31T12:00:00Z"),
};

describe("the code.announced notification", () => {
  it("reads as money off, the minimum and the end day", () => {
    const t = createTranslator({
      locale: "en",
      messages: en,
      namespace: "notifications.types.code.announced",
    });
    expect(t("title", params)).toBe("TechHub: SHOP15, $25 off");
    expect(t("body", params)).toBe("On orders over $50, until Dec 31.");
    expect(t("title", { ...params, type: "percent", value: 10 })).toBe(
      "TechHub: SHOP15, 10% off",
    );
    expect(t("body", { ...params, min: 0 })).toBe(
      "On any order, until Dec 31.",
    );
    // A code that never ends names no end day.
    expect(t("body", { ...params, ends: 0 })).toBe("On orders over $50.");
  });

  it("formats in every locale", () => {
    for (const [locale, messages] of Object.entries({ fa, ar, ckb })) {
      const t = createTranslator({
        locale,
        messages,
        namespace: "notifications.types.code.announced",
      });
      expect(t("title", params)).toContain("SHOP15");
      expect(t("body", params)).not.toContain("{");
    }
  });
});

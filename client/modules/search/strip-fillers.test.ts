import { expect, it } from "vitest";

import { stripFillers } from "./strip-fillers";

it.each([
  ["en", "I want an iPhone 18, please.", "iphone 18"],
  ["en", "I'm looking for the the running shoes", "running shoes"],
  ["en", "Show me Galaxy Buds", "galaxy buds"],
  ["en", "Atomic Habits", "atomic habits"],
  // Only whole words.
  ["en", "thermos", "thermos"],
  ["fa", "می‌خوام یه آیفون ۱۸ بخرم", "ایفون 18"],
  ["fa", "من دنبال هدفون می‌گردم", "هدفون"],
  ["fa", "کفش ورزشی رو نشون بده", "کفش ورزشی"],
  ["ar", "أريد أن أشتري سماعات", "سماعات"],
  ["ar", "ابحث عن آيفون من فضلك", "ایفون"],
] as const)("%s: %s → %s", (locale, heard, left) => {
  expect(stripFillers(heard, locale)).toBe(left);
});

it("keeps what was heard when nothing else is left", () => {
  expect(stripFillers(" I want ", "en")).toBe("I want");
  expect(stripFillers("می‌خوام", "fa")).toBe("می‌خوام");
});

import { expect, it } from "vitest";

import { normalizeSearch } from "../../src/lib/search.js";
import { understand } from "../../src/modules/search/heard.js";

const SHOP = [
  "apple iphone 18 pro max گوشی موبایل اپل الهواتف ابل مۆبایل cell phones",
  "apple airpods pro 3 هدفون اپل headphones audio",
  "apple macbook air 13 inch لپ تاپ اپل laptops",
  "samsung galaxy watch 9 سامسونگ wearables هوشمند",
  "samsung galaxy buds 4 هدفون سامسونگ headphones",
  "sony wh 1000xm6 سونی هدفون headphones",
  "nike air max نایکی کفش shoes men",
  "puma suede پوما کفش shoes",
  "mattel card set toys",
  "tropical fish ماهی food",
  "fourth wing rebecca yarros books",
];
const heard = (...guesses: string[]) =>
  understand(guesses.map(normalizeSearch), SHOP)?.text ?? null;

it.each([
  // As it is.
  ["iphone 18 pro", "iphone 18 pro"],
  ["کفش نایکی", "کفش نایکی"],
  // Split, misspelled, or both.
  ["i phone 18", "iphone 18"],
  ["air pods pro", "airpods pro"],
  ["sumsung galaxy bods", "samsung galaxy buds"],
  ["mack book", "macbook"],
  ["pooma shoes", "puma shoes"],
  // Latin names in the page's script.
  ["آیفون ۱۸", "iphone 18"],
  ["ایرپاد", "airpods"],
  ["گلکسی واچ", "galaxy watch"],
  ["ماك بوك", "macbook"],
  ["جالاكسي", "galaxy"],
  ["ئایفۆن", "iphone"],
  // Numbers in words, and other names for things.
  ["آیفون هجده", "iphone 18"],
  ["galaxy buds four", "galaxy buds 4"],
  ["ساعت سامسونگ", "watch سامسونگ"],
  ["sneakers", "shoes"],
  // A word the shop doesn't have.
  ["red shoes", "shoes"],
])("%s → %s", (said, found) => {
  expect(heard(said)).toBe(found);
});

it.each(["pizza", "beans", "harry potter", "what is the weather", "!?"])(
  "rather finds nothing than something odd: %s",
  (said) => {
    expect(heard(said)).toBeNull();
  },
);

it("takes the guess the shop can answer, the first of equals", () => {
  expect(heard("knight shoes", "nike shoes")).toBe("nike shoes");
  expect(heard("galaxy watch", "galaxy buds")).toBe("galaxy watch");
});

it("answers with words one product has", () => {
  expect(heard("nike headphones", "sony headphones")).toBe("sony headphones");
});

it("tells when words are left over", () => {
  expect(understand(["red shoes"], SHOP)?.whole).toBe(false);
  expect(understand(["air pods"], SHOP)?.whole).toBe(true);
});

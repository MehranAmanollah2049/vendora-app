import { expect, it } from "vitest";

import { spokenNumbers } from "./spoken-numbers";

it.each([
  ["iPhone eighteen Pro", "iPhone 18 Pro"],
  ["Galaxy S twenty five", "Galaxy S 25"],
  ["two hundred and fifty six gigabytes", "256 gigabytes"],
  ["Sony one thousand XM six", "Sony 1000 XM 6"],
  ["two thousand twenty six", "2026"],
  ["آیفون هجده", "آیفون 18"],
  ["پانصد و دوازده گیگ", "512 گیگ"],
  ["دویست و پنجاه و شش", "256"],
  ["تلویزیون سی و دو اینچ", "تلویزیون 32 اینچ"],
  ["آيفون ثمانية عشر", "آيفون 18"],
  ["خمسة وعشرون", "25"],
  ["مئتان وستة وخمسون", "256"],
  ["ئایفۆن هەژدە", "ئایفۆن 18"],
  ["دووسەد و پەنجا و شەش", "256"],
  // Two numbers stay two.
  ["thirteen fifteen", "13 15"],
  ["two and three", "2 and 3"],
  // Not numbers.
  ["Xbox One and shoes", "Xbox One and shoes"],
  ["کابل تایپ سی", "کابل تایپ سی"],
  ["کفش و ساعت", "کفش و ساعت"],
  ["often 18", "often 18"],
])("%s → %s", (said, typed) => {
  expect(spokenNumbers(said)).toBe(typed);
});

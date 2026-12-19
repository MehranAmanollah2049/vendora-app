import { expect, it } from "vitest";

import { storeInitials } from "./store-initials";

it.each([
  ["Gadget Corner", "GC"],
  ["TechHub", "TH"],
  ["Brew & Co", "BC"],
  ["lumen", "LU"],
  ["", ""],
])("%s → %s", (name, letters) => {
  expect(storeInitials(name)).toBe(letters);
});

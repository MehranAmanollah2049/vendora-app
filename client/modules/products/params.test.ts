import { createLoader } from "nuqs/server";
import { expect, it } from "vitest";

import { knownAttrs } from "./attributes";
import { productsPath } from "./keys";
import { listOf, listParsers, paramsOf } from "./params";
import type { AttributeFacet } from "./types";

const load = createLoader(listParsers);
const path = (search: string, cursor: string | null = null) =>
  decodeURIComponent(productsPath(listOf(load(search)), cursor));

it("asks the API for what the URL says", () => {
  expect(path("")).toBe("/products?sort=best-selling&facets=1");
  expect(
    path(
      "?category=phones&brand=apple,sony&price_min=0&price_max=5000&rating=4" +
        "&discount_min=10&in_stock=true&attrs=size:m,l;battery_min:3000.5",
    ),
  ).toBe(
    "/products?sort=best-selling&category=phones&brand=apple,sony&price_min=0" +
      "&price_max=5000&rating=4&discount_min=10&in_stock=1&attr.size=m,l" +
      "&attr.battery_min=3000.5&facets=1",
  );
  // Only the first page needs the facets.
  expect(path("?brand=apple", "c")).toBe(
    "/products?sort=best-selling&brand=apple&cursor=c",
  );
});

it("drops what the API would refuse", () => {
  expect(
    path(
      "?category=A%20b&brand=apple,,apple,X!&price_min=-5&rating=5" +
        "&discount_min=20&in_stock=maybe&attrs=Size:m;size:a%20b;;ram:8_gb",
    ),
  ).toBe("/products?sort=best-selling&brand=apple&attr.ram=8_gb&facets=1");
});

it("takes a filter that is off out of the URL", () => {
  expect(
    paramsOf({ brand: [], attrs: {}, in_stock: false, price_min: 0 }),
  ).toEqual({ brand: null, attrs: null, in_stock: null, price_min: 0 });
});

it("keeps only the attributes the results have, in their order", () => {
  const facets: AttributeFacet[] = [
    {
      key: "size",
      name: "Size",
      type: "select",
      options: [{ value: "m", label: "M", hex: null, count: 1 }],
    },
    {
      key: "battery",
      name: "Battery",
      type: "number",
      unit: null,
      min: 1,
      max: 9,
    },
    { key: "gps", name: "GPS", type: "boolean", count: 1 },
  ];
  const attrs = { gps: "1", battery_min: "3", size: "m,xxl", ram: "8_gb" };
  expect(Object.entries(knownAttrs(attrs, facets))).toEqual([
    ["gps", "1"],
    ["battery_min", "3"],
    ["size", "m"],
  ]);
});

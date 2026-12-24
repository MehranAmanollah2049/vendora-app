import { describe, expect, it } from "vitest";

import { nearestByHue } from "../../src/modules/catalog/color-hue.js";

const palette = [
  { value: "black", hex: "#111111" },
  { value: "white", hex: "#FFFFFF" },
  { value: "silver", hex: "#C0C0C0" },
  { value: "red", hex: "#D62828" },
  { value: "green", hex: "#2A9D47" },
  { value: "blue", hex: "#1E5BD6" },
  { value: "none" },
];

const near = (hex: string) => nearestByHue(hex, palette)?.value;

describe("nearestByHue", () => {
  it("puts a seller color under the nearest category color", () => {
    expect(near("#2E6B4F")).toBe("green");
    expect(near("#0B1F4D")).toBe("blue");
    expect(near("#8B1E2D")).toBe("red");
  });

  it("matches greys by lightness only", () => {
    expect(near("#2B2B2B")).toBe("black");
    expect(near("#F4F4F0")).toBe("white");
    expect(near("#A9A9AE")).toBe("silver");
  });

  it("answers nothing without colors", () => {
    expect(nearestByHue("#2E6B4F", palette.slice(-1))).toBeUndefined();
  });
});

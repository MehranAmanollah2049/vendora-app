import { describe, expect, it } from "vitest";

import type { CategoryForm } from "~/modules/seller/types";

import {
  draftOf,
  EMPTY_DRAFT,
  NEW,
  specProblem,
  stepOfField,
  stepProblem,
  toBody,
  variantsOf,
  type Draft,
} from "./new-product-draft";

const form: CategoryForm = {
  slug: "t-shirts",
  path: ["Fashion", "T-shirts"],
  specs: [
    {
      key: "weight",
      name: "Weight",
      type: "number",
      unit: "g",
      min: 50,
      max: 500,
      options: [],
      required: true,
    },
    {
      key: "organic",
      name: "Organic",
      type: "boolean",
      unit: null,
      min: null,
      max: null,
      options: [],
      required: false,
    },
  ],
  axes: [
    {
      key: "color",
      name: "Color",
      type: "color",
      options: [
        { value: "black", label: "Black", hex: "#111111" },
        { value: "white", label: "White", hex: "#FFFFFF" },
      ],
    },
    {
      key: "size",
      name: "Size",
      type: "select",
      options: ["S", "M", "L"].map((s) => ({ value: s, label: s, hex: null })),
    },
  ],
  brands: [{ slug: "acme", name: "Acme" }],
};

const draft: Draft = {
  ...EMPTY_DRAFT,
  category: "t-shirts",
  brand: "acme",
  title: { en: "Acme Tee", fa: " " },
  description: { en: "A soft cotton tee for every day." },
  specs: { weight: "۱۸۰" },
  // Picked in another order than the list's.
  picks: { color: [`${NEW}Forest Green`, "black"], size: ["L", "S"] },
  newColors: [
    { name: "Forest Green", hex: "#2E6B4F" },
    { name: "Unused", hex: "#000000" },
  ],
  photos: ["/api/v1/uploads/a.webp"],
  colorPhotos: {
    black: "/api/v1/uploads/black.webp",
    [`${NEW}Forest Green`]: "/api/v1/uploads/green.webp",
    // A color picked once, then dropped.
    white: "/api/v1/uploads/white.webp",
  },
};

describe("variantsOf", () => {
  it("crosses the picked options in the list's order, new colors last", () => {
    const variants = variantsOf(form, draft);
    expect(variants.map((v) => v.label)).toEqual([
      "Black · S",
      "Black · L",
      "Forest Green · S",
      "Forest Green · L",
    ]);
    expect(variants[2]!.hex).toBe("#2E6B4F");
    expect(new Set(variants.map((v) => v.key)).size).toBe(4);
  });

  it("is empty without axes or a form", () => {
    expect(variantsOf(undefined, draft)).toEqual([]);
    expect(variantsOf({ ...form, axes: [] }, draft)).toEqual([]);
  });
});

describe("specProblem", () => {
  const weight = form.specs[0]!;
  it("reads any digits and checks the range", () => {
    expect(specProblem(weight, "۱۸۰")).toBeUndefined();
    expect(specProblem(weight, "40")).toBe("range");
    expect(specProblem(weight, "abc")).toBe("range");
    expect(specProblem(weight, " ")).toBe("required");
    expect(specProblem(form.specs[1]!, undefined)).toBeUndefined();
  });
});

describe("stepProblem", () => {
  it("blocks each step until it is filled", () => {
    expect(stepProblem(1, EMPTY_DRAFT, form, 0)).toBe("pickCategory");
    expect(stepProblem(2, draft, form, 0)).toBeNull();
    expect(
      stepProblem(3, { ...draft, picks: { color: ["black"] } }, form, 0),
    ).toBe("pickEach");
    expect(stepProblem(4, draft, form, 0)).toBeNull();
    expect(
      stepProblem(4, { ...draft, colorPhotos: { black: "/b.webp" } }, form, 0),
    ).toBe("addColorPhotos");
    expect(stepProblem(6, draft, form, 0)).toBe("offerFields");
    expect(stepProblem(7, draft, form, 2)).toBe("confirmDifferent");
    expect(stepProblem(7, { ...draft, different: true }, form, 2)).toBeNull();
  });
});

describe("toBody", () => {
  it("sends numbers, used new colors by name and one offer per variant", () => {
    const variants = variantsOf(form, draft);
    const offers = Object.fromEntries(
      variants.map((v) => [v.key, { price: "12.50", stock: "۳" }]),
    );
    const body = toBody(form, { ...draft, offers });
    expect(body.specs).toEqual({ weight: 180, organic: false });
    expect(body.title).toEqual({ en: "Acme Tee" });
    expect(body.colors).toEqual([{ name: "Forest Green", hex: "#2E6B4F" }]);
    expect(body.colorImages).toEqual({
      black: "/api/v1/uploads/black.webp",
      "Forest Green": "/api/v1/uploads/green.webp",
    });
    expect(body.variants).toHaveLength(4);
    expect(body.variants[2]).toMatchObject({
      attrs: { color: "Forest Green", size: "S" },
      price: 1250,
      stock: 3,
      warrantyMonths: 12,
      shipsInDays: 2,
    });
    expect(body).not.toHaveProperty("different");
  });

  it("maps a server field to its step", () => {
    expect(stepOfField("specs.weight")).toBe(2);
    expect(stepOfField("variants.0.attrs")).toBe(3);
    expect(stepOfField("images.0")).toBe(4);
    expect(stepOfField("colorImages.black")).toBe(4);
  });
});

describe("draftOf", () => {
  it("brings a sent body back into the wizard as it was", () => {
    const offers = Object.fromEntries(
      variantsOf(form, draft).map((v, i) => [
        v.key,
        { price: `1${i}.50`, stock: String(i) },
      ]),
    );
    const body = toBody(form, { ...draft, offers, warranty: "6" });
    const back = draftOf(
      { ...body, id: "p1", status: "rejected", reason: "Blurry photos." },
      form,
    );
    expect(toBody(form, back)).toEqual(body);
    expect(back.picks.color).toContain(`${NEW}Forest Green`);
    expect(back.specs.weight).toBe("180");
  });
});

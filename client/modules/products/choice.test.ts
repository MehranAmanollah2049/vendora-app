import { expect, it } from "vitest";

import { choiceOf, variantFor } from "./choice";
import type { ProductDetail, ProductOffer } from "./types";

const offer = (id: string, price: number) => ({ id, price }) as ProductOffer;
const variant = (color: string, storage: string, offers: ProductOffer[]) => ({
  id: `${color}-${storage}`,
  attrs: { color, storage },
  image: null,
  offers,
});
const axis = (key: string) => ({ key, name: key, type: "select" as const });
const product: Pick<ProductDetail, "axes" | "variants"> = {
  axes: [
    { ...axis("color"), options: [] },
    { ...axis("storage"), options: [] },
  ],
  variants: [
    variant("black", "128", []),
    variant("black", "256", [offer("a", 900), offer("b", 950)]),
    variant("white", "128", [offer("c", 800)]),
    variant("white", "256", []),
  ],
};
const none = { variant: null, offer: null };
const chosen = (params: Partial<typeof none | Record<string, string>>) => {
  const { variant, offer } = choiceOf(product, { ...none, ...params });
  return [variant.id, offer?.id];
};

it("starts at the cheapest, and follows the URL", () => {
  expect(chosen({})).toEqual(["white-128", "c"]);
  expect(chosen({ variant: "black-256" })).toEqual(["black-256", "a"]);
  expect(chosen({ variant: "black-256", offer: "b" })).toEqual([
    "black-256",
    "b",
  ]);
  expect(chosen({ offer: "b" })).toEqual(["black-256", "b"]);
});

it("falls back when what the URL names is gone", () => {
  expect(chosen({ variant: "black-256", offer: "gone" })).toEqual([
    "black-256",
    "a",
  ]);
  expect(chosen({ variant: "gone" })).toEqual(["white-128", "c"]);
  expect(chosen({ variant: "black-128" })).toEqual(["black-128", undefined]);
  const soldOut = {
    variants: product.variants.map((v) => ({ ...v, offers: [] })),
  };
  expect(choiceOf(soldOut, none).variant.id).toBe("black-128");
});

it("an option keeps what is above it and moves what is below", () => {
  const black = product.variants[1]!;
  const white = product.variants[2]!;
  expect(variantFor(product, white, 0, "black")?.id).toBe("black-256");
  expect(variantFor(product, black, 0, "white")?.id).toBe("white-128");
  expect(variantFor(product, black, 1, "256")?.id).toBe("black-256");
  expect(variantFor(product, black, 1, "128")).toBeUndefined();
});

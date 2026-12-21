import { describe, expect, it } from "vitest";

import { rowOf, verdictOf } from "./compare";
import type { ComparedProduct, ProductSpec } from "./types";

const num = (value: number): ProductSpec => ({
  key: "k",
  name: "K",
  type: "number",
  value,
  unit: null,
});
const attr = (better: "higher" | "lower" | null) => ({
  key: "k",
  name: "K",
  better,
});

describe("rowOf", () => {
  it("marks the highest or the lowest, a tie on both", () => {
    expect(rowOf(attr("higher"), [num(3), num(5), num(5)]).best).toEqual([
      false,
      true,
      true,
    ]);
    expect(rowOf(attr("lower"), [num(3), num(5)]).best).toEqual([true, false]);
  });
  it("compares amounts that are options", () => {
    const option = (value: string): ProductSpec => ({
      key: "k",
      name: "K",
      type: "text",
      values: [value],
    });
    expect(
      rowOf(attr("higher"), [option("512 GB"), option("1 TB"), null]).best,
    ).toEqual([false, true, false]);
    expect(rowOf(attr("higher"), [option("4K"), option("8K")]).best).toEqual([
      false,
      false,
    ]);
  });
  it("marks nothing when all are equal, not comparable or alone", () => {
    const equal = rowOf(attr("higher"), [num(5), num(5)]);
    expect(equal).toMatchObject({ same: true, best: [false, false] });
    expect(rowOf(attr(null), [num(3), num(5)]).best).toEqual([false, false]);
    expect(rowOf(attr("higher"), [num(3), null])).toMatchObject({
      same: false,
      best: [false, false],
    });
  });
});

describe("verdictOf", () => {
  const product = (over: Partial<ComparedProduct>) =>
    ({
      rating: { avg: 4, count: 2 },
      price: 100,
      stock: 1,
      sales30d: 0,
      ...over,
    }) as ComparedProduct;
  it("gives each badge to the one real leader", () => {
    const rows = [rowOf(attr("higher"), [num(1), num(2), num(1)])];
    expect(
      verdictOf(
        [
          // Sold out: its price can't win. No reviews: nor its rating.
          product({ price: 0, stock: 0, sales30d: 9 }),
          product({ price: 90, sales30d: 5 }),
          product({ rating: { avg: 0, count: 0 } }),
        ],
        rows,
      ),
    ).toEqual([
      { wins: 0, leads: ["sales"] },
      { wins: 1, leads: ["price", "specs"] },
      { wins: 0, leads: [] },
    ]);
  });
});

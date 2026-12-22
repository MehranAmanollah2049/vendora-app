import { describe, expect, it } from "vitest";

import { pagesAround } from "./panel-pager";

describe("pagesAround", () => {
  it("offers the ends and the neighbours, with gaps between", () => {
    expect(pagesAround(1, 1)).toEqual([1]);
    expect(pagesAround(1, 2)).toEqual([1, 2]);
    expect(pagesAround(1, 9)).toEqual([1, 2, null, 9]);
    expect(pagesAround(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
    expect(pagesAround(3, 9)).toEqual([1, 2, 3, 4, null, 9]);
    expect(pagesAround(9, 9)).toEqual([1, null, 8, 9]);
  });
});

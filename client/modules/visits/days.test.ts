import { describe, expect, it } from "vitest";

import type { Visit } from "./types";

import { byDay } from "./days";

const at = (id: string, visitedAt: Date) =>
  ({ id, visitedAt: visitedAt.toISOString() }) as Visit;

describe("byDay", () => {
  it("groups by local calendar day, keeping the order", () => {
    const evening = new Date(2026, 11, 22, 21, 0);
    const morning = new Date(2026, 11, 22, 7, 0);
    const before = new Date(2026, 11, 21, 23, 59);
    const days = byDay([at("a", evening), at("b", morning), at("c", before)]);
    expect(days.map(([, v]) => v.map((x) => x.id))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
    expect(days[1]![0].getDate()).toBe(21);
  });
});

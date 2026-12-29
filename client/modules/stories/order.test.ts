import { expect, it } from "vitest";

import { resumeAt, rowOrder } from "./order";
import type { StoryRing } from "./types";

const ring = (slug: string, ids: string[]) =>
  ({
    store: { id: slug, slug, name: slug, logo: null, isPlatform: false },
    stories: ids.map((id) => ({ id })),
  }) as StoryRing;

it("puts stores with unseen stories first, keeping the server's order", () => {
  const rings = [ring("a", ["a1"]), ring("b", ["b1", "b2"]), ring("c", ["c1"])];
  const order = rowOrder(rings, ["a1", "b1"]).map((r) => r.store.slug);
  expect(order).toEqual(["b", "c", "a"]);
});

it("opens a store at its first unseen story, or from the start when all are seen", () => {
  const r = ring("a", ["1", "2", "3"]);
  expect(resumeAt(r, [])).toBe(0);
  expect(resumeAt(r, ["1", "2"])).toBe(2);
  expect(resumeAt(r, ["1", "2", "3"])).toBe(0);
});

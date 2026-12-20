import { expect, it } from "vitest";

import {
  HEIGHT,
  priceSpots,
  priceTicks,
  smoothLine,
  WIDTH,
} from "./price-chart";

it("the axis has at most 5 round prices around the line", () => {
  expect(priceTicks([102_900, 114_900])).toEqual([
    120_000, 115_000, 110_000, 105_000, 100_000,
  ]);
  for (const prices of [[999], [99, 120], [1, 1], [12_345, 987_654]]) {
    const ticks = priceTicks(prices);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(5);
    expect(ticks[0]).toBeGreaterThan(Math.max(...prices));
    expect(ticks.at(-1)).toBeLessThanOrEqual(Math.min(...prices));
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(0);
  }
});

it("days keep their distance", () => {
  const points = [
    { day: "2026-12-01", price: 300 },
    { day: "2026-12-02", price: 200 },
    { day: "2026-12-11", price: 100 },
  ];
  expect(priceSpots(points, [300, 200, 100])).toEqual([
    { x: 0, y: 0 },
    { x: WIDTH / 10, y: HEIGHT / 2 },
    { x: WIDTH, y: HEIGHT },
  ]);
});

it("the line never leaves the prices it joins", () => {
  const ys = [100, 100, 10, 12, 190, 190, 60];
  const line = smoothLine(ys.map((y, i) => ({ x: i * 50, y })));
  const curves = line.split("C").slice(1);
  expect(curves).toHaveLength(ys.length - 1);
  curves.forEach((curve, i) => {
    const [, y1, , y2, , y] = curve.split(" ").map(Number);
    const [low, high] = [ys[i]!, ys[i + 1]!].sort((a, b) => a - b);
    for (const at of [y1, y2, y]) {
      expect(at).toBeGreaterThanOrEqual(low!);
      expect(at).toBeLessThanOrEqual(high!);
    }
  });
});

import type { PricePoint } from "./types";

/** The chart's own units: its box is stretched to the space there is. */
export const WIDTH = 1000;
export const HEIGHT = 200;
const MAX_STEPS = 4;

type Spot = { x: number; y: number };

/** The y axis: round steps around the prices, the highest first. Cents. */
export function priceTicks(prices: number[]): number[] {
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  for (let unit = 100; ; unit *= 10) {
    for (const step of [unit, unit * 2, unit * 5]) {
      // A little air, so the line never runs along the edge.
      const bottom = Math.max(0, Math.floor((low - step / 4) / step));
      const top = Math.ceil((high + step / 4) / step);
      if (top - bottom > MAX_STEPS) continue;
      return Array.from(
        { length: top - bottom + 1 },
        (_, i) => (top - i) * step,
      );
    }
  }
}

/** Where each price goes; days without one leave their space. */
export function priceSpots(points: PricePoint[], ticks: number[]): Spot[] {
  const times = points.map((p) => Date.parse(p.day));
  const [first, last] = [times[0]!, times.at(-1)!];
  const [top, bottom] = [ticks[0]!, ticks.at(-1)!];
  return points.map(({ price }, i) => ({
    x: ((times[i]! - first) / (last - first)) * WIDTH,
    y: ((top - price) / (top - bottom)) * HEIGHT,
  }));
}

/** A smooth line through the spots, as an SVG path. A monotone cubic
 * (Fritsch–Carlson): it never shows a price lower or higher than the real
 * ones. */
export function smoothLine(spots: Spot[]): string {
  const slopes = spots
    .slice(1)
    .map((s, i) => (s.y - spots[i]!.y) / (s.x - spots[i]!.x));
  const tangents = spots.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i]!;
    const after = slopes[i] ?? before;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  slopes.forEach((slope, i) => {
    if (slope === 0) return;
    const a = tangents[i]! / slope;
    const b = tangents[i + 1]! / slope;
    const size = Math.hypot(a, b);
    if (size <= 3) return;
    tangents[i] = (3 / size) * a * slope;
    tangents[i + 1] = (3 / size) * b * slope;
  });
  const n = (value: number) => Number(value.toFixed(2));
  return spots
    .map(({ x, y }, i) => {
      if (i === 0) return `M${n(x)} ${n(y)}`;
      const from = spots[i - 1]!;
      const third = (x - from.x) / 3;
      const start = `${n(from.x + third)} ${n(from.y + tangents[i - 1]! * third)}`;
      const end = `${n(x - third)} ${n(y - tangents[i]! * third)}`;
      return `C${start} ${end} ${n(x)} ${n(y)}`;
    })
    .join("");
}

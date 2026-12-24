// Seller colors (PRD §4.2) are filtered under the category color nearest
// them by hue: "Forest Green" counts as Green.

/** `#RRGGBB` → hue in degrees, chroma and lightness in 0–1. */
function hsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  ) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, c: 0, l };
  const h =
    max === r
      ? ((g - b) / d + 6) % 6
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  return { h: h * 60, c: d, l };
}

/** Greys (black, white, silver) have next to no chroma: they match by
 * lightness. */
const GREY = 0.12;

/** The option whose color is nearest `hex`, or `undefined` without any. */
export function nearestByHue<T extends { hex?: string | null }>(
  hex: string,
  options: T[],
): T | undefined {
  const me = hsl(hex);
  const distance = (other: string) => {
    const o = hsl(other);
    if (me.c < GREY || o.c < GREY) {
      // A grey is only near another grey.
      return me.c < GREY === o.c < GREY
        ? Math.abs(me.l - o.l)
        : 10 + Math.abs(me.l - o.l);
    }
    const dh = Math.abs(me.h - o.h);
    return Math.min(dh, 360 - dh) / 180 + Math.abs(me.l - o.l) / 4;
  };
  let best: T | undefined;
  let bestDistance = Infinity;
  for (const option of options) {
    if (!option.hex) continue;
    const d = distance(option.hex);
    if (d < bestDistance) [best, bestDistance] = [option, d];
  }
  return best;
}

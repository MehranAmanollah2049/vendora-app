import type { AttributeFacet } from "./types";

type Attrs = Record<string, string>;

export const chosenValues = (attrs: Attrs, key: string) =>
  attrs[key]?.split(",") ?? [];

const numberAt = (attrs: Attrs, key: string) => {
  const n = Number(attrs[key] ?? NaN);
  return Number.isNaN(n) ? null : n;
};
export const chosenRange = (attrs: Attrs, key: string) => ({
  from: numberAt(attrs, `${key}_min`),
  to: numberAt(attrs, `${key}_max`),
});

/** `attrs` with some keys changed; an empty value takes its key out. */
export function withAttrs(attrs: Attrs, change: Record<string, string>): Attrs {
  return Object.fromEntries(
    Object.entries({ ...attrs, ...change }).filter(([, value]) => value),
  );
}

/** Only what the results' own attributes know: another category drops the
 * filters it doesn't have (PRD §4.17). */
export function knownAttrs(attrs: Attrs, facets: AttributeFacet[]): Attrs {
  const known = facets.map((facet) => {
    const { key } = facet;
    if (facet.type === "number") {
      const { from, to } = chosenRange(attrs, key);
      return {
        [`${key}_min`]: String(from ?? ""),
        [`${key}_max`]: String(to ?? ""),
      };
    }
    if (facet.type === "boolean") {
      return { [key]: attrs[key] === "1" ? "1" : "" };
    }
    return {
      [key]: chosenValues(attrs, key)
        .filter((value) => facet.options.some((o) => o.value === value))
        .join(),
    };
  });
  const kept = withAttrs({}, Object.assign({}, ...known) as Attrs);
  // In the URL's own order, so nothing changes when all is known.
  return Object.fromEntries(
    Object.keys(attrs).flatMap((key) => (kept[key] ? [[key, kept[key]]] : [])),
  );
}

import type { City } from "./types";

const LETTERS: Record<string, string> = { ي: "ی", ى: "ی", ك: "ک", ة: "ه" };

/** As the server's `normalizeSearch` (PRD §4.18): case, accents and the
 * Arabic and Persian forms of a letter don't matter. */
const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[يىكة]/g, (c) => LETTERS[c]!)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** By the city's or the country's name; the id is the English name, so that
 * works in every language. */
export function matchCities(cities: City[], search: string): City[] {
  const q = normalize(search);
  return cities.filter(({ id, name, country }) =>
    [name, country, id].some((text) => normalize(text).includes(q)),
  );
}

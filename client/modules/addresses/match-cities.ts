import { normalizeSearch } from "~/lib/normalize-search";

import type { City } from "./types";

/** By the city's or the country's name; the id is the English name, so that
 * works in every language. */
export function matchCities(cities: City[], search: string): City[] {
  const q = normalizeSearch(search);
  return cities.filter(({ id, name, country }) =>
    [name, country, id].some((text) => normalizeSearch(text).includes(q)),
  );
}

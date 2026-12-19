import type { Locale } from "../../lib/locale.js";
import { CITIES } from "./cities.js";

/** The `City` shape the API returns (PRD §7.3), in one language. */
export type PublicCity = { id: string; name: string; country: string };

export function listCities(locale: Locale): PublicCity[] {
  // Here and not in the client: not every browser knows ckb country names.
  const countries = new Intl.DisplayNames(locale, { type: "region" });
  return CITIES.map(({ id, country, name }) => ({
    id,
    name: name[locale],
    country: countries.of(country)!,
  }));
}

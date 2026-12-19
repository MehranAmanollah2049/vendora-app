import type { Locale } from "../../lib/locale.js";
import { CITIES } from "./cities.js";

/** The `City` shape the API returns (PRD §7.3), in one language. */
export type PublicCity = { id: string; name: string; country: string };

/** Here and not in the client: not every browser knows ckb country names. */
export const countryNames = (locale: Locale) =>
  new Intl.DisplayNames(locale, { type: "region" });

/** A city we know, by its English name, in `locale`; any other as written. */
export function cityName(city: string, locale: Locale): string {
  return CITIES.find((c) => c.name.en === city)?.name[locale] ?? city;
}

export function listCities(locale: Locale): PublicCity[] {
  const countries = countryNames(locale);
  return CITIES.map(({ id, country, name }) => ({
    id,
    name: name[locale],
    country: countries.of(country)!,
  }));
}

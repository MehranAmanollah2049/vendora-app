import type { Locale } from "../../lib/locale.js";
import { CITIES } from "./cities.js";

/** The `City` shape the API returns (PRD §7.3), in one language. */
export type PublicCity = { id: string; name: string; country: string };

/** Here and not in the client: not every browser knows ckb country names. */
const countryNames = (locale: Locale) =>
  new Intl.DisplayNames(locale, { type: "region" });

/** An ISO-2 country in `locale`; anything else as written (`of` would throw). */
export function countryName(country: string, locale: Locale): string {
  return /^[A-Z]{2}$/.test(country)
    ? countryNames(locale).of(country)!
    : country;
}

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

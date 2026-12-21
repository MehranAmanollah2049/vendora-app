import { setTimeout as sleep } from "node:timers/promises";

import { trusted } from "mongoose";

import {
  placeAt,
  searchPlaces,
  type Place,
} from "../../lib/drivers/geocoder.js";
import { AppError, isDuplicateKeyError } from "../../lib/errors.js";
import type { Locale } from "../../lib/locale.js";
import { logger } from "../../lib/logger.js";
import { CITIES } from "./cities.js";
import { COUNTRIES } from "./countries.js";
import { GeoCache } from "./geo-cache.model.js";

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

/** The `Country` shape the API returns (PRD §7.3), by name in `locale`. */
export function listCountries(
  locale: Locale,
): { code: string; name: string }[] {
  const names = new Intl.DisplayNames(locale, {
    type: "region",
    fallback: "none",
  });
  // A few have no Kurdish name yet: the Arabic one reads best then.
  const arabic = countryNames("ar");
  return COUNTRIES.map((code) => ({
    code,
    name: names.of(code) ?? arabic.of(code)!,
  })).sort((a, b) => a.name.localeCompare(b.name, locale));
}

const CACHE_MS = 24 * 60 * 60 * 1000;
/** Nominatim's policy: at most one request a second, from all of us. */
const GAP_MS = 1000;
/** With a longer queue than this, better say so than keep people waiting. */
const MAX_WAIT_MS = 4000;

const busy = () => new AppError(503, "MAP_UNAVAILABLE", "The map is busy");

/** Takes the next free second and waits for it. Kept in the database, as every
 * serverless instance shares the one limit. */
async function waitTurn(): Promise<void> {
  const now = new Date();
  let before;
  try {
    before = await GeoCache.findOneAndUpdate(
      {
        _id: "queue",
        nextAt: trusted({ $lte: new Date(now.getTime() + MAX_WAIT_MS) }),
      },
      [{ $set: { nextAt: { $add: [{ $max: ["$nextAt", now] }, GAP_MS] } } }],
      {
        upsert: true,
        updatePipeline: true,
        returnDocument: "before",
        lean: true,
      },
    );
  } catch (error) {
    // It is there but too long, so the upsert tried to add a second one.
    if (isDuplicateKeyError(error)) throw busy();
    throw error;
  }
  const wait = (before?.nextAt?.getTime() ?? 0) - now.getTime();
  if (wait > 0) await sleep(wait);
}

/** The answer of the last day, or a new one from Nominatim. */
async function cached<T>(key: string, ask: () => Promise<T>): Promise<T> {
  const hit = await GeoCache.findById(key).lean();
  if (hit?.answer) return JSON.parse(hit.answer) as T;
  await waitTurn();
  let answer: T;
  try {
    answer = await ask();
  } catch (error) {
    logger.warn({ err: error }, "Nominatim failed");
    throw busy();
  }
  await GeoCache.updateOne(
    { _id: key },
    {
      answer: JSON.stringify(answer),
      expiresAt: new Date(Date.now() + CACHE_MS),
    },
    { upsert: true },
  );
  return answer;
}

export function findPlaces(q: string, locale: Locale): Promise<Place[]> {
  const text = q.toLowerCase().replace(/\s+/g, " ");
  return cached(`search:${locale}:${text}`, () => searchPlaces(text, locale));
}

/** `null` where there is no address, such as the sea. */
export function findPlaceAt(
  { lat, lng }: Place["location"],
  locale: Locale,
): Promise<Place | null> {
  // About a metre: a pin that hardly moved asks nothing new.
  const point = { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
  return cached(`reverse:${locale}:${point.lat},${point.lng}`, () =>
    placeAt(point, locale),
  );
}

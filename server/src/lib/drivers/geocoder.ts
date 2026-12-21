// OpenStreetMap's Nominatim (PRD §4.22, §8.3): places by name and by point.
// Throws on a timeout or any error answer. Call it only through the geo
// service, which caches and keeps to one request a second.
import { getEnv } from "../../config/env.js";
import type { Locale } from "../locale.js";

export type Place = {
  /** The whole address on one line. */
  name: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  city: string | null;
  line1: string | null;
  postalCode: string | null;
  location: { lat: number; lng: number };
};

/** One result of Nominatim's `jsonv2` format; `error` instead of the rest
 * where there is nothing, such as the sea. */
export type NominatimPlace = {
  error?: string;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
};

export function toPlace(found: NominatimPlace): Place | null {
  const a = found.address ?? {};
  const country = a.country_code?.toUpperCase();
  const lat = Number(found.lat);
  const lng = Number(found.lon);
  if (!country || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const road = a.road ?? a.pedestrian ?? a.footway;
  return {
    name: found.display_name ?? "",
    country,
    city:
      a.city ??
      a.town ??
      a.village ??
      a.municipality ??
      a.county ??
      a.state ??
      null,
    line1: road
      ? [road, a.house_number].filter(Boolean).join(" ")
      : (a.neighbourhood ?? a.suburb ?? null),
    postalCode: a.postcode ?? null,
    location: { lat, lng },
  };
}

async function ask<T>(
  path: "search" | "reverse",
  params: Record<string, string>,
  locale: Locale,
): Promise<T> {
  const { NOMINATIM_USER_AGENT, APP_URL } = getEnv();
  const query = new URLSearchParams({
    ...params,
    format: "jsonv2",
    addressdetails: "1",
    // Kurdish names are often missing: Arabic is what the streets say then.
    "accept-language": { en: "en", fa: "fa,en", ar: "ar,en", ckb: "ckb,ar,en" }[
      locale
    ],
  });
  const res = await fetch(
    `https://nominatim.openstreetmap.org/${path}?${query.toString()}`,
    {
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT ?? `Vendora/1.0 (+${APP_URL})`,
        Referer: APP_URL,
      },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!res.ok) throw new Error(`Nominatim answered ${res.status}`);
  return (await res.json()) as T;
}

export async function searchPlaces(
  q: string,
  locale: Locale,
): Promise<Place[]> {
  const found = await ask<NominatimPlace[]>(
    "search",
    { q, limit: "5" },
    locale,
  );
  return found.flatMap((f) => toPlace(f) ?? []);
}

export async function placeAt(
  { lat, lng }: Place["location"],
  locale: Locale,
): Promise<Place | null> {
  return toPlace(
    await ask<NominatimPlace>(
      "reverse",
      { lat: String(lat), lon: String(lng), zoom: "18" },
      locale,
    ),
  );
}

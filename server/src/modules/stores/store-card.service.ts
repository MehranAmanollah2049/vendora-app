import mongoose, { type Types } from "mongoose";

import { localize, type L10n, type Locale } from "../../lib/locale.js";
import { cityName, countryNames } from "../geo/geo.service.js";
import type { PublicStoreCard } from "./store-card.types.js";

type StoreRow = {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  isPlatform: boolean;
  logo?: string;
  description?: L10n;
  address: { country: string; city: string };
  rating: { avg: number; count: number };
  stats: { salesCount: number; productCount: number };
  likes: number;
};

/** The active stores that sell something, the most sales first.
 * shortcut: a raw collection, until stores have a model (6A). */
export async function popularStores(
  limit: number,
  locale: Locale,
): Promise<PublicStoreCard[]> {
  const stores = await mongoose.connection
    .collection<StoreRow>("stores")
    .find({ status: "active", "stats.productCount": { $gt: 0 } })
    .sort({ "stats.salesCount": -1, _id: 1 })
    .limit(limit)
    .toArray();
  const countries = countryNames(locale);
  return stores.map((s) => ({
    slug: s.slug,
    name: s.name,
    isPlatform: s.isPlatform,
    logo: s.logo ?? null,
    description: s.description ? localize(s.description, locale) : null,
    city: cityName(s.address.city, locale),
    country: countries.of(s.address.country)!,
    rating: { avg: s.rating.avg, count: s.rating.count },
    salesCount: s.stats.salesCount,
    productCount: s.stats.productCount,
    likes: s.likes,
  }));
}

import { trusted } from "mongoose";

import { localize, type Locale } from "../../lib/locale.js";
import { cityName, countryName } from "../geo/geo.service.js";
import type { PublicStoreCard } from "./store-card.types.js";
import { Store, type StoreFields } from "./store.model.js";

/** The stores people see: active, and selling something. */
export const LISTED = {
  status: "active" as const,
  "stats.productCount": trusted({ $gt: 0 }),
};

export const storeCard = (s: StoreFields, locale: Locale): PublicStoreCard => ({
  slug: s.slug,
  name: s.name,
  isPlatform: s.isPlatform,
  logo: s.logo ?? null,
  description: s.description ? localize(s.description, locale) : null,
  city: cityName(s.address.city, locale),
  country: countryName(s.address.country, locale),
  rating: { avg: s.rating.avg, count: s.rating.count },
  salesCount: s.stats.salesCount,
  productCount: s.stats.productCount,
  likes: s.likes,
});

/** The ones with the most sales first. */
export async function popularStores(
  limit: number,
  locale: Locale,
): Promise<PublicStoreCard[]> {
  const stores = await Store.find(LISTED)
    .sort({ "stats.salesCount": -1, _id: 1 })
    .limit(limit)
    .lean();
  return stores.map((s) => storeCard(s, locale));
}

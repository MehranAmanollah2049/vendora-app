import { trusted } from "mongoose";

import { localize, type Locale } from "../../lib/locale.js";
import { pageOf, rankItems } from "../../lib/ranked-page.js";
import { normalizeSearch } from "../../lib/search.js";
import { Category } from "../catalog/category.model.js";
import { Offer, onSaleAt } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { countryName } from "../geo/geo.service.js";
import { LISTED, storeCard } from "./store-card.service.js";
import type { PublicStoreCard } from "./store-card.types.js";
import {
  STORE_RATINGS,
  STORE_TYPES,
  type ListStoresQuery,
  type StoreSort,
  type StoreType,
} from "./store-list.schemas.js";
import type { PublicStoreFacets } from "./store-list.types.js";
import { Store, type StoreFields } from "./store.model.js";

const PAGE = 24;

/** A store with all the filters look at. */
type StoreRow = StoreFields & {
  type: StoreType;
  /** As its card shows it. */
  stars: number;
  /** The top categories it sells in, by id. */
  categories: Set<string>;
  onSale: boolean;
};

/** What each sort compares, the smallest first, then what breaks its ties. */
const SORTS: Record<StoreSort, (s: StoreFields) => [number, number]> = {
  popular: (s) => [-s.stats.salesCount, 0],
  liked: (s) => [-s.likes, -s.stats.salesCount],
  rating: (s) => [-s.rating.avg, -s.rating.count],
  products: (s) => [-s.stats.productCount, -s.stats.salesCount],
  newest: (s) => [-s.createdAt.getTime(), 0],
};

/** shortcut: reads every store and the products they sell for each answer,
 * fine for a few hundred stores behind the CDN; cache the categories on the
 * store when there are more. */
async function loadRows(): Promise<StoreRow[]> {
  // Sales start and end by themselves, so the cached `hasDeals` can be late.
  const [stores, sold, products] = await Promise.all([
    Store.find(LISTED).lean(),
    Offer.aggregate<{
      _id: StoreFields["_id"];
      products: StoreFields["_id"][];
      onSale: boolean;
    }>([
      { $match: { status: "active" } },
      {
        $group: {
          _id: "$storeId",
          products: { $addToSet: "$productId" },
          onSale: { $max: onSaleAt(new Date()) },
        },
      },
    ]),
    Product.find({ status: "approved" }).select("categoryId").lean(),
  ]);
  const categories = await Category.find({
    _id: trusted({ $in: products.map((p) => p.categoryId) }),
  })
    .select("ancestors")
    .lean();
  const topOf = new Map(
    categories.map((c) => [String(c._id), String(c.ancestors[0] ?? c._id)]),
  );
  const soldIn = new Map(
    products.map((p) => [String(p._id), topOf.get(String(p.categoryId))]),
  );
  const soldBy = new Map(sold.map((s) => [String(s._id), s]));
  return stores.map((s) => {
    const own = soldBy.get(String(s._id));
    return {
      ...s,
      type: s.isPlatform ? "official" : s.businessType,
      stars: Math.round(s.rating.avg * 10) / 10,
      categories: new Set(
        own?.products.flatMap((id) => soldIn.get(String(id)) ?? []),
      ),
      onSale: own?.onSale ?? false,
    };
  });
}

/** One page of the stores a query asks for (PRD §12.10), as cards. */
export async function listStores(
  query: ListStoresQuery,
  locale: Locale,
): Promise<{
  items: PublicStoreCard[];
  nextCursor: string | null;
  total: number;
  facets?: PublicStoreFacets;
}> {
  const [all, categories] = await Promise.all([
    loadRows(),
    Category.find({ parentId: null, isActive: true })
      .select("name slug")
      .sort({ order: 1, _id: 1 })
      .lean(),
  ]);

  const words = normalizeSearch(query.q ?? "").split(" ");
  const wanted = categories
    .filter((c) => query.cat?.includes(c.slug))
    .map((c) => String(c._id));
  const tests: Partial<
    Record<keyof PublicStoreFacets | "q", (s: StoreRow) => boolean>
  > = {
    ...(query.q && {
      // Nothing matches text without a letter or a digit.
      q: ({ name }) =>
        words[0] !== "" &&
        words.every((word) => normalizeSearch(name).includes(word)),
    }),
    ...(query.cat && {
      categories: (s) => wanted.some((id) => s.categories.has(id)),
    }),
    ...(query.country && {
      countries: (s) => query.country!.includes(s.address.country),
    }),
    ...(query.rating && { rating: (s) => s.stars >= query.rating! }),
    ...(query.type && { type: (s) => query.type!.includes(s.type) }),
    ...(query.deals && { deals: (s) => s.onSale }),
    ...(query.fast1d && { fast1d: (s) => s.stats.shipsInDays <= 1 }),
  };
  /** The stores that pass every filter, but for one facet's own. */
  const passing = (except?: keyof PublicStoreFacets) =>
    all.filter((s) =>
      Object.entries(tests).every(([key, test]) => key === except || test(s)),
    );

  const facets = (): PublicStoreFacets => {
    const count = (
      facet: keyof PublicStoreFacets,
      has: (s: StoreRow) => boolean,
    ) => passing(facet).filter(has).length;
    // From all the stores, so another filter never reorders them.
    const countries = [...Map.groupBy(all, (s) => s.address.country)].sort(
      ([a, x], [b, y]) => y.length - x.length || a.localeCompare(b),
    );
    return {
      categories: categories
        .map((c) => ({ ...c, id: String(c._id) }))
        .filter(({ id }) => all.some((s) => s.categories.has(id)))
        .map(({ id, slug, name }) => ({
          slug,
          name: localize(name, locale),
          count: count("categories", (s) => s.categories.has(id)),
        })),
      countries: countries.map(([code]) => ({
        code,
        name: countryName(code, locale),
        count: count("countries", (s) => s.address.country === code),
      })),
      rating: Object.fromEntries(
        STORE_RATINGS.map((n) => [n, count("rating", (s) => s.stars >= n)]),
      ),
      type: Object.fromEntries(
        STORE_TYPES.map((type) => [
          type,
          count("type", (s) => s.type === type),
        ]),
      ) as PublicStoreFacets["type"],
      deals: count("deals", (s) => s.onSale),
      fast1d: count("fast1d", (s) => s.stats.shipsInDays <= 1),
    };
  };

  const ranked = rankItems(passing(), (s) => [
    ...SORTS[query.sort](s),
    s._id.toHexString(),
  ]);
  const { items, nextCursor } = pageOf(ranked, query.cursor, PAGE);
  return {
    items: items.map((s) => storeCard(s, locale)),
    nextCursor,
    total: ranked.length,
    ...(query.facets && { facets: facets() }),
  };
}

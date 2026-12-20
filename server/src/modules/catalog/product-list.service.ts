import type { Types } from "mongoose";

import type { Locale } from "../../lib/locale.js";
import { pageOf, rankItems } from "../../lib/ranked-page.js";
import { normalizeSearch, wordPatterns } from "../../lib/search.js";
import { dealCards, dealOffers, nextEnd } from "./deal.service.js";
import { productCards } from "./product-card.service.js";
import type {
  PublicDealCard,
  PublicProductCard,
} from "./product-card.types.js";
import type { PublicFacets } from "./product-facets.types.js";
import { filterProducts, type ProductRow } from "./product-filter.service.js";
import type {
  ListDealsQuery,
  ListProductsQuery,
  ProductSort,
} from "./product-list.schemas.js";

const PAGE = 24;

const sales = (row: ProductRow) => -row.stats.salesCount;
const none = () => 0;

/** What each sort compares, the smallest first, then what breaks its ties. */
const SORTS: Record<
  Exclude<ProductSort, "relevance">,
  [(row: ProductRow) => number, (row: ProductRow) => number]
> = {
  "best-selling": [sales, none],
  newest: [(row) => -row.createdAt.getTime(), none],
  "most-viewed": [(row) => -row.stats.viewCount, sales],
  "top-rated": [(row) => -row.stats.ratingAvg, (row) => -row.stats.ratingCount],
  "lowest-price": [(row) => row.card.price, sales],
  "highest-price": [(row) => -row.card.price, sales],
  "biggest-discount": [(row) => -row.card.discountPct, sales],
  "ending-soon": [
    (row) => row.card.saleEndsAt?.getTime() ?? 0,
    (row) => -row.card.discountPct,
  ],
};

/**
 * The products on offer a query asks for (PRD §4.17), in order. Prices and
 * discounts are filtered and sorted by what the cards show now, not by the
 * cached stats: a sale starts and ends by itself. Sold-out products come last
 * in every sort. With `storeId`, only that store's offers count.
 */
export async function rankProducts(
  query: ListProductsQuery,
  locale: Locale,
  storeId?: Types.ObjectId,
) {
  const words = wordPatterns(query.q ?? "");
  // Nothing matches text without a letter or a digit.
  const match = query.q
    ? {
        $and: words.length
          ? words.map((w) => ({ searchText: w }))
          : [{ _id: null }],
      }
    : {};
  const { rows, facets } = await filterProducts(match, query, locale, {
    storeId,
  });

  // Without words there is nothing to be relevant to.
  const sort =
    query.sort && (query.q || query.sort !== "relevance")
      ? query.sort
      : query.q
        ? "relevance"
        : "best-selling";
  const inTitle = (row: ProductRow) => {
    const text = normalizeSearch(Object.values(row.title).join(" "));
    return words.every((word) => word.test(text)) ? -1 : 0;
  };
  const [by, tie] = sort === "relevance" ? [inTitle, sales] : SORTS[sort];

  return { ranked: rank(rows, by, tie), facets };
}

const rank = (
  rows: ProductRow[],
  by: (row: ProductRow) => number,
  tie: (row: ProductRow) => number,
) =>
  rankItems(rows, (row) => [
    row.card.stock > 0 ? 0 : 1,
    by(row),
    tie(row),
    row._id.toHexString(),
  ]);

/** One page of them, as cards. */
export async function listProducts(
  query: ListProductsQuery,
  locale: Locale,
  storeId?: Types.ObjectId,
): Promise<{
  items: PublicProductCard[];
  nextCursor: string | null;
  total: number;
  facets?: PublicFacets;
}> {
  const { ranked, facets } = await rankProducts(query, locale, storeId);
  const { items: rows, nextCursor } = pageOf(ranked, query.cursor, PAGE);
  return {
    items: await productCards(
      rows.map((row) => row.card),
      locale,
      storeId,
    ),
    nextCursor,
    total: ranked.length,
    ...(query.facets && { facets: facets() }),
  };
}

/** One page of the flash deals (PRD §12.11), filtered as any list. `deals` is
 * about all of them, whatever the filters. */
export async function listDeals(
  query: ListDealsQuery,
  locale: Locale,
): Promise<{
  items: PublicDealCard[];
  nextCursor: string | null;
  total: number;
  facets?: PublicFacets;
  deals: { total: number; maxDiscountPct: number; nextEndsAt: string | null };
}> {
  const deals = await dealOffers(new Date());
  const filtered = await filterProducts({}, query, locale, { deals });
  const ranked = rank(filtered.rows, ...SORTS[query.sort]);
  const { items: rows, nextCursor } = pageOf(ranked, query.cursor, PAGE);
  const dealOf = new Map(deals.map((d) => [String(d.productId), d]));
  return {
    items: await dealCards(
      rows.map((row) => dealOf.get(String(row._id))!),
      locale,
    ),
    nextCursor,
    total: ranked.length,
    ...(query.facets && { facets: filtered.facets() }),
    deals: {
      total: deals.length,
      // The biggest comes first.
      maxDiscountPct: deals[0]?.discountPct ?? 0,
      nextEndsAt: nextEnd(deals),
    },
  };
}

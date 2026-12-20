import type { Locale } from "../../lib/locale.js";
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

/** A product's place in the list, compared part by part. */
type Rank = [soldOut: number, by: number, tie: number, id: string];

function compare(a: Rank, b: Rank): number {
  const i = a.findIndex((part, i) => part !== b[i]);
  return i < 0 ? 0 : a[i]! < b[i]! ? -1 : 1;
}

const toCursor = (rank: Rank) => rank.join("_");

function fromCursor(cursor: string): Rank {
  const [soldOut, by, tie, id] = cursor.split("_");
  return [Number(soldOut), Number(by), Number(tie), id!];
}

/**
 * The products on offer a query asks for (PRD §4.17), in order. Prices and
 * discounts are filtered and sorted by what the cards show now, not by the
 * cached stats: a sale starts and ends by itself. Sold-out products come last
 * in every sort.
 */
export async function rankProducts(query: ListProductsQuery, locale: Locale) {
  const words = wordPatterns(query.q ?? "");
  // Nothing matches text without a letter or a digit.
  const match = query.q
    ? {
        $and: words.length
          ? words.map((w) => ({ searchText: w }))
          : [{ _id: null }],
      }
    : {};
  const { rows, facets } = await filterProducts(match, query, locale);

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

function rank(
  rows: ProductRow[],
  by: (row: ProductRow) => number,
  tie: (row: ProductRow) => number,
) {
  return rows
    .map((row) => ({
      row,
      rank: [
        row.card.stock > 0 ? 0 : 1,
        by(row),
        tie(row),
        row._id.toHexString(),
      ] satisfies Rank,
    }))
    .sort((a, b) => compare(a.rank, b.rank));
}

/** The page after `cursor`, and where the next one starts. */
function pageOf(ranked: ReturnType<typeof rank>, cursor: string | undefined) {
  const after = cursor && fromCursor(cursor);
  const left = after
    ? ranked.filter(({ rank }) => compare(rank, after) > 0)
    : ranked;
  const shown = left.slice(0, PAGE);
  return {
    rows: shown.map(({ row }) => row),
    nextCursor: left.length > PAGE ? toCursor(shown.at(-1)!.rank) : null,
  };
}

/** One page of them, as cards. */
export async function listProducts(
  query: ListProductsQuery,
  locale: Locale,
): Promise<{
  items: PublicProductCard[];
  nextCursor: string | null;
  total: number;
  facets?: PublicFacets;
}> {
  const { ranked, facets } = await rankProducts(query, locale);
  const { rows, nextCursor } = pageOf(ranked, query.cursor);
  return {
    items: await productCards(
      rows.map((row) => row.card),
      locale,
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
  const filtered = await filterProducts({}, query, locale, deals);
  const ranked = rank(filtered.rows, ...SORTS[query.sort]);
  const { rows, nextCursor } = pageOf(ranked, query.cursor);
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

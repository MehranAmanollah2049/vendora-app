import type { Locale } from "../../lib/locale.js";
import { normalizeSearch } from "../../lib/search.js";
import { productCards } from "./product-card.service.js";
import type { PublicProductCard } from "./product-card.types.js";
import type { PublicFacets } from "./product-facets.types.js";
import { filterProducts, type ProductRow } from "./product-filter.service.js";
import type { ListProductsQuery, ProductSort } from "./product-list.schemas.js";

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

/** Every word starts a word of the text (PRD §4.18). Normalized words are
 * letters and digits only, so they are safe in a RegExp. */
const hasWords = (words: string[]) =>
  words.map((word) => new RegExp(`(^| )${word}`));

/**
 * One page of the products on offer (PRD §4.17), as cards. Prices and
 * discounts are filtered and sorted by what the cards show now, not by the
 * cached stats: a sale starts and ends by itself. Sold-out products come last
 * in every sort.
 */
export async function listProducts(
  query: ListProductsQuery,
  locale: Locale,
): Promise<{
  items: PublicProductCard[];
  nextCursor: string | null;
  total: number;
  facets?: PublicFacets;
}> {
  const words = query.q
    ? hasWords(normalizeSearch(query.q).split(" ").filter(Boolean))
    : [];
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

  const after = query.cursor && fromCursor(query.cursor);
  const ranked = rows
    .map((row) => ({
      row,
      rank: [
        row.card.stock > 0 ? 0 : 1,
        by(row),
        tie(row),
        row._id.toHexString(),
      ] satisfies Rank,
    }))
    .filter(({ rank }) => !after || compare(rank, after) > 0)
    .sort((a, b) => compare(a.rank, b.rank));
  const shown = ranked.slice(0, PAGE);
  return {
    items: await productCards(
      shown.map(({ row }) => row.card),
      locale,
    ),
    nextCursor: ranked.length > PAGE ? toCursor(shown.at(-1)!.rank) : null,
    total: rows.length,
    ...(query.facets && { facets: facets() }),
  };
}

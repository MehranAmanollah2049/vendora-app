import {
  parseAsString,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";

/** In the order they are offered (PRD §4.17). */
export const PRODUCT_SORTS = [
  "relevance",
  "best-selling",
  "newest",
  "most-viewed",
  "top-rated",
  "lowest-price",
  "highest-price",
  "biggest-discount",
] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

/** What the server accepts. */
const MAX_QUERY = 100;

/** The list's state in the URL; the server page and the browser both read it
 * with these. */
export const listParsers = {
  q: parseAsString,
  sort: parseAsStringLiteral(PRODUCT_SORTS),
};

export type ProductList = { q: string; sort: ProductSort };

/** The sorts on offer: "Most relevant" needs something to be relevant to. */
export const sortsFor = (q: string): readonly ProductSort[] =>
  q ? PRODUCT_SORTS : PRODUCT_SORTS.slice(1);

/** The list a URL asks for. The first sort on offer is the default. */
export function listOf(params: inferParserType<typeof listParsers>) {
  const q = (params.q ?? "").trim().slice(0, MAX_QUERY).trim();
  const sorts = sortsFor(q);
  const sort =
    params.sort && sorts.includes(params.sort) ? params.sort : sorts[0]!;
  return { q, sort } satisfies ProductList;
}

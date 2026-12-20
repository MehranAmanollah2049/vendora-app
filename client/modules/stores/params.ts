import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsNumberLiteral,
  parseAsString,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";

/** In the order they are offered, the default first (PRD §12.10). */
export const STORE_SORTS = [
  "popular",
  "liked",
  "rating",
  "products",
  "newest",
] as const;
export type StoreSort = (typeof STORE_SORTS)[number];
export const STORE_RATINGS = [4.5, 4] as const;
export const STORE_TYPES = ["official", "company", "individual"] as const;

/** What the server accepts. */
const MAX_QUERY = 100;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COUNTRY = /^[A-Z]{2}$/;

/** The list's state in the URL, by the API's names; the server page and the
 * browser both read it with these. */
export const storeParsers = {
  q: parseAsString,
  sort: parseAsStringLiteral(STORE_SORTS),
  cat: parseAsArrayOf(parseAsString),
  country: parseAsArrayOf(parseAsString),
  rating: parseAsNumberLiteral(STORE_RATINGS),
  type: parseAsArrayOf(parseAsStringLiteral(STORE_TYPES)),
  deals: parseAsBoolean,
  fast1d: parseAsBoolean,
};

/** `q` is one of them: it has a chip and "Clear all" clears it. */
export type StoreFilters = {
  q: string;
  /** Top categories. */
  cat: string[];
  /** ISO-2. */
  country: string[];
  rating: (typeof STORE_RATINGS)[number] | null;
  type: (typeof STORE_TYPES)[number][];
  deals: boolean;
  fast1d: boolean;
};
export type StoreList = { sort: StoreSort; filters: StoreFilters };

/** Every filter off, in the URL. */
export const NO_STORE_FILTERS = {
  q: null,
  cat: null,
  country: null,
  rating: null,
  type: null,
  deals: null,
  fast1d: null,
};

const only = (list: string[] | null, pattern: RegExp) =>
  [...new Set(list)].filter((value) => pattern.test(value));

/** The list a URL asks for. A hand-typed one can hold anything; only what the
 * API accepts is kept. */
export const storeListOf = (
  params: inferParserType<typeof storeParsers>,
): StoreList => ({
  sort: params.sort ?? STORE_SORTS[0],
  filters: {
    q: (params.q ?? "").trim().slice(0, MAX_QUERY).trim(),
    cat: only(params.cat, SLUG),
    country: only(params.country, COUNTRY),
    rating: params.rating,
    type: [...new Set(params.type)],
    deals: params.deals ?? false,
    fast1d: params.fast1d ?? false,
  },
});

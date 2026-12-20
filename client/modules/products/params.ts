import {
  createParser,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsNumberLiteral,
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
/** The flash deals' own, the default first (PRD §12.11). */
export const DEAL_SORTS = [
  "biggest-discount",
  "ending-soon",
  "best-selling",
  "lowest-price",
  "newest",
] as const;
export type ProductSort =
  (typeof PRODUCT_SORTS)[number] | (typeof DEAL_SORTS)[number];

/** What the server accepts. */
const MAX_QUERY = 100;

/** "4 stars & up", "25% off or more"; 1 is any sale. */
export const RATING_STEPS = [4, 3] as const;
export const DISCOUNT_STEPS = [1, 10, 25, 50] as const;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const isSlug = (text: string) => SLUG.test(text);
const ATTRIBUTE =
  /^([a-z][a-z0-9_]{0,60}):(\d+\.\d+|[a-z0-9_]+(?:,[a-z0-9_]+)*)$/;

/** Attribute filters by the API's names: `size:m,l;battery_min:3000`. */
const parseAsAttributes = createParser<Record<string, string>>({
  parse: (text) =>
    Object.fromEntries(
      text.split(";").flatMap((part) => {
        const [, key, value] = ATTRIBUTE.exec(part) ?? [];
        return key && value ? [[key, value]] : [];
      }),
    ),
  serialize: (attrs) =>
    Object.entries(attrs)
      .map(([key, value]) => `${key}:${value}`)
      .join(";"),
  eq: (a, b) => JSON.stringify(a) === JSON.stringify(b),
});

/** The list's state in the URL; the server page and the browser both read it
 * with these. */
export const listParsers = {
  q: parseAsString,
  sort: parseAsStringLiteral([...PRODUCT_SORTS, "ending-soon"] as const),
  category: parseAsString,
  brand: parseAsArrayOf(parseAsString),
  seller: parseAsArrayOf(parseAsString),
  price_min: parseAsInteger,
  price_max: parseAsInteger,
  rating: parseAsNumberLiteral(RATING_STEPS),
  discount_min: parseAsNumberLiteral(DISCOUNT_STEPS),
  in_stock: parseAsBoolean,
  ships_within: parseAsBoolean,
  warranty: parseAsBoolean,
  attrs: parseAsAttributes,
};
type ListParams = inferParserType<typeof listParsers>;

/** PRD §4.17. Prices are cents; `attrs` is keyed as the API's `attr.<key>`. */
export type Filters = {
  category: string | null;
  brand: string[];
  seller: string[];
  price_min: number | null;
  price_max: number | null;
  rating: (typeof RATING_STEPS)[number] | null;
  discount_min: (typeof DISCOUNT_STEPS)[number] | null;
  in_stock: boolean;
  ships_within: boolean;
  warranty: boolean;
  attrs: Record<string, string>;
};

export type ProductList = {
  q: string;
  sort: ProductSort;
  filters: Filters;
  /** The flash deals instead of every product. */
  deals?: true;
  /** The slug of the one store whose offers count. */
  store?: string;
};

/** What "Clear all" leaves. */
export const NO_FILTERS: Filters = {
  category: null,
  brand: [],
  seller: [],
  price_min: null,
  price_max: null,
  rating: null,
  discount_min: null,
  in_stock: false,
  ships_within: false,
  warranty: false,
  attrs: {},
};

/** A change of filters as URL parameters: what is off leaves the URL. */
export const paramsOf = <C extends object>(change: C) =>
  Object.fromEntries(
    Object.entries(change).map(([key, value]) => [
      key,
      value === false ||
      (typeof value === "object" &&
        value !== null &&
        Object.keys(value as object).length === 0)
        ? null
        : (value as unknown),
    ]),
  ) as { [K in keyof C]: C[K] | null };

const MAX_CENTS = 9_999_999_999;
const slugs = (list: string[] | null) => [...new Set(list)].filter(isSlug);
const cents = (value: number | null) =>
  value !== null && value >= 0 && value <= MAX_CENTS ? value : null;

/** A hand-typed URL can hold anything; only what the API accepts is kept. */
const filtersOf = (params: ListParams): Filters => ({
  category: slugs(params.category === null ? [] : [params.category])[0] ?? null,
  brand: slugs(params.brand),
  seller: slugs(params.seller),
  price_min: cents(params.price_min),
  price_max: cents(params.price_max),
  rating: params.rating,
  discount_min: params.discount_min,
  in_stock: params.in_stock ?? false,
  ships_within: params.ships_within ?? false,
  warranty: params.warranty ?? false,
  attrs: params.attrs ?? {},
});

/** The sorts on offer: "Most relevant" needs something to be relevant to. */
export const sortsFor = (q: string): readonly ProductSort[] =>
  q ? PRODUCT_SORTS : PRODUCT_SORTS.slice(1);

/** The list a URL asks for. The first sort on offer is the default. `fixed` is
 * what the page itself is about: its category or its brand. */
export function listOf(params: ListParams, fixed: Partial<Filters> = {}) {
  const q = (params.q ?? "").trim().slice(0, MAX_QUERY).trim();
  const sorts = sortsFor(q);
  const sort =
    params.sort && sorts.includes(params.sort) ? params.sort : sorts[0]!;
  const filters = { ...filtersOf(params), ...fixed };
  return { q, sort, filters } satisfies ProductList;
}

/** The same for `/deals`, which has its own sorts and no search. */
export function dealsOf(params: ListParams) {
  const sort = DEAL_SORTS.find((s) => s === params.sort) ?? DEAL_SORTS[0];
  return {
    q: "",
    sort,
    filters: filtersOf(params),
    deals: true,
  } satisfies ProductList;
}

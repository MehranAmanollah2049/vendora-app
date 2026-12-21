// Apart from queries.ts: the server page uses these too.
import type { ProductList } from "./params";

export const productKeys = {
  list: (locale: string, list: ProductList) =>
    ["products", "list", locale, list] as const,
  detail: (locale: string, id: string) =>
    ["products", "detail", locale, id] as const,
  compare: (locale: string, ids: string[]) =>
    ["products", "compare", locale, ids] as const,
  /** `price`: the variant's now, so a sale's end asks again. */
  prices: (variantId: string, days: number, price: number | undefined) =>
    ["products", "prices", variantId, days, price] as const,
};

/** One page of a list. The first, without a cursor, brings the facets. */
export function productsPath(
  { q, sort, filters, deals, store }: ProductList,
  cursor: string | null,
) {
  const query = new URLSearchParams({ sort });
  const { attrs, ...rest } = filters;
  for (const [key, value] of Object.entries(rest)) {
    // `null`, `false` and an empty list are no filter; a price can be 0.
    const text = value === true ? "1" : String(value || (value === 0 ? 0 : ""));
    if (text) query.set(key, text);
  }
  for (const [key, value] of Object.entries(attrs)) {
    query.set(`attr.${key}`, value);
  }
  if (q) query.set("q", q);
  if (cursor) query.set("cursor", cursor);
  else query.set("facets", "1");
  const path = store ? `stores/${store}/products` : "products";
  return `/${deals ? "deals" : path}?${query}`;
}

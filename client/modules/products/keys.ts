// Apart from queries.ts: the server page uses these too.
import type { ProductList } from "./params";

export const productKeys = {
  list: (locale: string, list: ProductList) =>
    ["products", "list", locale, list] as const,
};

/** One page of a list, the first without a cursor. */
export function productsPath({ q, sort }: ProductList, cursor: string | null) {
  const query = new URLSearchParams({ sort });
  if (q) query.set("q", q);
  if (cursor) query.set("cursor", cursor);
  return `/products?${query}`;
}

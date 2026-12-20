// Apart from queries.ts: the server page uses these too.
import type { StoreList } from "./params";

export const storeKeys = {
  likes: () => ["stores", "likes"] as const,
  list: (locale: string, list: StoreList) =>
    ["stores", "list", locale, list] as const,
};

/** One page of the list. The first, without a cursor, brings the facets. */
export function storesPath(
  { sort, filters }: StoreList,
  cursor: string | null,
) {
  const query = new URLSearchParams({ sort });
  for (const [key, value] of Object.entries(filters)) {
    // `null`, `false` and an empty list are no filter.
    const text = value === true ? "1" : String(value || "");
    if (text) query.set(key, text);
  }
  if (cursor) query.set("cursor", cursor);
  else query.set("facets", "1");
  return `/stores?${query}`;
}

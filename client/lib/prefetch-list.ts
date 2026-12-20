import { dehydrate, type QueryKey } from "@tanstack/react-query";

import type { Locale } from "~/i18n/routing";

import type { Paginated } from "./api-client";
import { fetchPublicEnvelope } from "./api-server";
import { makeQueryClient } from "./query-client";

/** For a page rendered on the server: a list's first page, and the query
 * cache with it. Without an answer the browser asks again. */
export async function prefetchList<T, M extends { nextCursor: string | null }>(
  queryKey: QueryKey,
  path: string,
  locale: Locale,
) {
  const first = await fetchPublicEnvelope<Paginated<T, M>>(path, locale);
  const queryClient = makeQueryClient();
  if (first) {
    queryClient.setQueryData(queryKey, { pages: [first], pageParams: [null] });
  }
  return { first, state: dehydrate(queryClient) };
}

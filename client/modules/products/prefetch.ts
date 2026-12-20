import { dehydrate } from "@tanstack/react-query";

import type { Locale } from "~/i18n/routing";
import type { Paginated } from "~/lib/api-client";
import { fetchPublicEnvelope } from "~/lib/api-server";
import { makeQueryClient } from "~/lib/query-client";

import { productKeys, productsPath } from "./keys";
import type { ProductList } from "./params";
import type { ProductCardData, ProductListMeta } from "./types";

/** For a page rendered on the server: a list's first page, and the query
 * cache with it. Without an answer the browser asks again. */
export async function prefetchProducts(list: ProductList, locale: Locale) {
  const first = await fetchPublicEnvelope<
    Paginated<ProductCardData, ProductListMeta>
  >(productsPath(list, null), locale);
  const queryClient = makeQueryClient();
  if (first) {
    queryClient.setQueryData(productKeys.list(locale, list), {
      pages: [first],
      pageParams: [null],
    });
  }
  return { first, state: dehydrate(queryClient) };
}

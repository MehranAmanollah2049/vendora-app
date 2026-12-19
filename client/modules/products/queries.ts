import {
  infiniteQueryOptions,
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";

import { productKeys, productsPath } from "./keys";
import type { ProductList } from "./params";
import type { ProductCardData, ProductListMeta } from "./types";

const listQuery = (locale: string, list: ProductList) =>
  infiniteQueryOptions({
    queryKey: productKeys.list(locale, list),
    queryFn: ({ pageParam, signal }) =>
      api.list<ProductCardData, ProductListMeta>(
        productsPath(list, pageParam),
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    staleTime: 60_000,
  });

/** A list that grows as it is scrolled. While another sort or search loads,
 * the old results stay (`isPlaceholderData`). */
export function useProducts(list: ProductList) {
  return useInfiniteQuery({
    ...listQuery(useLocale(), list),
    placeholderData: keepPreviousData,
    // It would ask for every page again and move what is being read.
    refetchOnWindowFocus: false,
  });
}

/** Loads a list that is about to be asked for. */
export function usePrefetchProducts() {
  const client = useQueryClient();
  const locale = useLocale();
  return (list: ProductList) =>
    void client.prefetchInfiniteQuery(listQuery(locale, list));
}

/** Says that `list` is what `from` already answered, so it isn't asked again. */
export function useSameProducts() {
  const client = useQueryClient();
  const locale = useLocale();
  return (list: ProductList, from: ReturnType<typeof useProducts>["data"]) =>
    client.setQueryData(listQuery(locale, list).queryKey, from);
}

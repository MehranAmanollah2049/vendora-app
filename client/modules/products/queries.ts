import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";

import { productKeys, productsPath } from "./keys";
import type { ProductList } from "./params";
import type { ProductCardData, ProductListMeta } from "./types";

/** A list that grows as it is scrolled. While another sort or search loads,
 * the old results stay (`isPlaceholderData`). */
export function useProducts(list: ProductList) {
  return useInfiniteQuery({
    queryKey: productKeys.list(useLocale(), list),
    queryFn: ({ pageParam, signal }) =>
      api.list<ProductCardData, ProductListMeta>(
        productsPath(list, pageParam),
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    // It would ask for every page again and move what is being read.
    refetchOnWindowFocus: false,
  });
}

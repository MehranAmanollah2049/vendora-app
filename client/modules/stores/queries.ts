import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";

import { storeKeys, storesPath } from "./keys";
import type { StoreList } from "./params";
import type { StoreCardData, StoreListMeta } from "./types";

/** A list that grows as it is scrolled. While another one loads, the old
 * results stay (`isPlaceholderData`). */
export function useStores(list: StoreList) {
  return useInfiniteQuery({
    queryKey: storeKeys.list(useLocale(), list),
    queryFn: ({ pageParam, signal }) =>
      api.list<StoreCardData, StoreListMeta>(storesPath(list, pageParam), {
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    // It would ask for every page again and move what is being read.
    refetchOnWindowFocus: false,
  });
}

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";

import type { Suggestions, Trending } from "./types";

/** The server suggests nothing for less. */
export const MIN_QUERY = 2;
/** The longest text it accepts. */
export const MAX_QUERY = 100;

export const searchKeys = {
  suggest: (locale: string, q: string) =>
    ["search", "suggest", locale, q] as const,
  trending: (locale: string) => ["search", "trending", locale] as const,
};

/** `data.q` is the text it answers: the last one stays while the next loads. */
export function useSuggestions(q: string) {
  return useQuery({
    queryKey: searchKeys.suggest(useLocale(), q),
    queryFn: async ({ signal }) => ({
      q,
      ...(await api.get<Suggestions>(
        `/search/suggest?q=${encodeURIComponent(q)}`,
        { signal },
      )),
    }),
    enabled: q.length >= MIN_QUERY,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useTrending() {
  return useQuery({
    queryKey: searchKeys.trending(useLocale()),
    queryFn: ({ signal }) => api.get<Trending>("/search/trending", { signal }),
    staleTime: 5 * 60_000,
  });
}

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api, readCookie } from "~/lib/api-client";

import type { ReviewValues } from "./schemas";
import type { Reviewable, StoreReview, StoreReviewsMeta } from "./types";

export const reviewKeys = {
  store: (locale: string, slug: string) =>
    ["reviews", "store", locale, slug] as const,
  reviewable: () => ["reviews", "reviewable"] as const,
};

/** The buyers' reviews of a store, the newest first. */
export function useStoreReviews(slug: string) {
  return useInfiniteQuery({
    queryKey: reviewKeys.store(useLocale(), slug),
    queryFn: ({ pageParam, signal }) =>
      api.list<StoreReview, StoreReviewsMeta>(
        `/stores/${slug}/reviews${pageParam ? `?cursor=${pageParam}` : ""}`,
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/** What the signed-in person received from a store. */
export function useReviewable(slug: string) {
  return useQuery({
    queryKey: [...reviewKeys.reviewable(), useLocale(), slug],
    queryFn: ({ signal }) =>
      api.get<Reviewable[]>(`/stores/${slug}/reviewable`, { signal }),
    enabled: () => readCookie("csrf_token") !== undefined,
  });
}

export function usePostReview() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      productId,
      ...review
    }: ReviewValues & { productId: string; store: string }) =>
      api.put(`/products/${productId}/reviews/me`, review),
    // Also after "already reviewed": the list was old.
    onSettled: () =>
      client.invalidateQueries({ queryKey: reviewKeys.reviewable() }),
  });
}

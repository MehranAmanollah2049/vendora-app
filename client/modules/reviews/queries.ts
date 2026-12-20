import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { toast } from "sonner";

import { usePathname, useRouter } from "~/i18n/navigation";
import { api, readCookie } from "~/lib/api-client";
import { withProgress } from "~/lib/progress";
import { withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import type { ReviewSort } from "./params";
import type { ReviewValues } from "./schemas";
import type {
  OwnReviews,
  ProductReview,
  ProductReviewsMeta,
  Reviewable,
  ReviewVote,
  StoreReview,
  StoreReviewsMeta,
} from "./types";

export const reviewKeys = {
  store: (locale: string, slug: string) =>
    ["reviews", "store", locale, slug] as const,
  reviewable: () => ["reviews", "reviewable"] as const,
  product: (productId: string) => ["reviews", "product", productId] as const,
  own: (productId: string) => ["reviews", "own", productId] as const,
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

const isMember = () => readCookie("csrf_token") !== undefined;

/** To the login page and back, for what only members do. */
export function useToLogin() {
  const router = useRouter();
  const pathname = usePathname();
  return () =>
    router.push(withReturnTo("/login", pathname + window.location.search));
}

/** A product's reviews, `limit` at a time. While another sort or filter
 * loads, the old ones stay (`isPlaceholderData`). */
export function useProductReviews(
  productId: string,
  list: { sort: ReviewSort; stars: number | null; limit: number | null },
) {
  const { sort, stars, limit } = list;
  return useInfiniteQuery({
    queryKey: [...reviewKeys.product(productId), list],
    queryFn: ({ pageParam, signal }) => {
      const query = new URLSearchParams({ sort, limit: String(limit) });
      if (stars) query.set("stars", String(stars));
      if (pageParam) query.set("cursor", pageParam);
      return api.list<ProductReview, ProductReviewsMeta>(
        `/products/${productId}/reviews?${query}`,
        { signal },
      );
    },
    // Phones load fewer: not before it is known.
    enabled: limit !== null,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

/** The signed-in person's review of a product, and their votes there. */
export function useOwnReviews(productId: string) {
  return useQuery({
    queryKey: reviewKeys.own(productId),
    queryFn: ({ signal }) =>
      api.get<OwnReviews>(`/products/${productId}/reviews/me`, { signal }),
    enabled: isMember,
  });
}

/** Writes the person's review of a product, or changes it. */
export function useSaveReview() {
  const changed = useReviewChanged();
  return useMutation({
    mutationFn: ({
      productId,
      ...review
    }: ReviewValues & { productId: string; store?: string }) =>
      api.put(`/products/${productId}/reviews/me`, review),
    // Also after "already reviewed": the list was old.
    onSettled: (_data, _error, { productId }) => changed(productId),
  });
}

export function useDeleteReview(productId: string) {
  const changed = useReviewChanged();
  return useMutation({
    mutationFn: () => api.delete(`/products/${productId}/reviews/me`),
    onSettled: () => changed(productId),
  });
}

function useReviewChanged() {
  const client = useQueryClient();
  return (productId: string) =>
    Promise.all(
      [
        reviewKeys.reviewable(),
        reviewKeys.product(productId),
        reviewKeys.own(productId),
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
}

/** The like and the dislike of one review. */
export function useReviewVote(
  productId: string,
  review: Pick<ProductReview, "id" | "likes" | "dislikes">,
) {
  const client = useQueryClient();
  const errorText = useErrorText();
  const toLogin = useToLogin();
  const { data } = useOwnReviews(productId);
  const { mutate, isPending } = useMutation({
    mutationFn: (value: ReviewVote["value"]) => {
      const path = `/votes/review/${review.id}`;
      return withProgress(
        value
          ? api.put<ReviewVote>(path, { value })
          : api.delete<ReviewVote>(path),
      );
    },
    onSuccess: (vote) => {
      const key = reviewKeys.own(productId);
      // Not known yet: then all of them are asked for.
      if (!client.getQueryData(key)) {
        return client.invalidateQueries({ queryKey: key });
      }
      client.setQueryData<OwnReviews>(
        key,
        (own) =>
          own && {
            ...own,
            votes: [...own.votes.filter((v) => v.id !== vote.id), vote],
          },
      );
    },
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
  const own = data?.votes.find((v) => v.id === review.id);
  const value = own?.value ?? 0;
  return {
    /** Whether the person's votes are known. */
    known: data !== undefined,
    value,
    likes: own?.likes ?? review.likes,
    dislikes: own?.dislikes ?? review.dislikes,
    /** The same vote again takes it back. */
    vote: (next: 1 | -1) => {
      if (!isMember()) toLogin();
      else if (!isPending) mutate(value === next ? 0 : next);
    },
  };
}

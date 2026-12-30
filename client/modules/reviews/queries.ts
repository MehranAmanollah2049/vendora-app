import {
  keepPreviousData,
  type QueryKey,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { toast } from "sonner";

import { router } from "~/i18n/router";
import { api, readCookie } from "~/lib/api-client";
import { debounceTaps } from "~/lib/debounce-taps";
import { PERSONAL } from "~/lib/query-client";
import { here, withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import { TOAST_MS } from "~/ui/sonner";

import type { MyQuestion } from "~/modules/questions/types";

import type { ReviewSort } from "./params";
import type { ReviewValues } from "./schemas";
import type {
  OwnReviews,
  ProductReview,
  ProductReviewsMeta,
  MyPostsMeta,
  MyReview,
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
  /** Account → Reviews & questions: both tabs, since each has both counts. */
  mine: () => ["reviews", "mine"] as const,
};

/** A product's posts come in the page's language: their queries end with it,
 * and the keys above match every language. */
const useOwnKey = (productId: string) => [
  ...reviewKeys.own(productId),
  useLocale(),
];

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
    meta: PERSONAL,
  });
}

const isMember = () => readCookie("csrf_token") !== undefined;

/** To the login page and back, for what only members do. */
export function useToLogin() {
  return () => router.push(withReturnTo("/login", here()));
}

/** A product's reviews, `limit` at a time. While another sort or filter
 * loads, the old ones stay (`isPlaceholderData`). */
export function useProductReviews(
  productId: string,
  list: { sort: ReviewSort; stars: number | null; limit: number | null },
) {
  const { sort, stars, limit } = list;
  return useInfiniteQuery({
    queryKey: [...reviewKeys.product(productId), useLocale(), list],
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

/** One of the person's own lists (PRD §7.3): a page on desktop (`page`),
 * pages added on scroll on phones (`page` null). */
export function useMyPosts<T extends "reviews" | "questions">(
  kind: T,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: [...reviewKeys.mine(), kind, useLocale(), page ?? "all"],
    queryFn: ({ pageParam, signal }) =>
      api.list<T extends "reviews" ? MyReview : MyQuestion, MyPostsMeta>(
        `/me/${kind}?page=${pageParam}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: on && isMember,
    meta: PERSONAL,
  });
}

/** The signed-in person's review of a product, and their votes there. */
export function useOwnReviews(productId: string) {
  return useQuery({
    queryKey: useOwnKey(productId),
    queryFn: async ({ signal }) =>
      rememberVotes(
        await api.get<OwnReviews>(`/products/${productId}/reviews/me`, {
          signal,
        }),
      ),
    enabled: isMember,
    meta: PERSONAL,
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
      // An admin's is `approved` at once (PRD §1.1).
      api.put<{ id: string; status: "pending" | "approved" }>(
        `/products/${productId}/reviews/me`,
        review,
      ),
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
        reviewKeys.mine(),
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
}

/** The like and the dislike of one review. */
export function useReviewVote(
  productId: string,
  review: Pick<ProductReview, "id" | "likes" | "dislikes">,
) {
  const { data } = useOwnReviews(productId);
  return useVote("review", review, useOwnKey(productId), data);
}

// The newest counts this tab has seen per post: the lists are public and
// cached up to a minute, so signing out must not bring older ones back.
const newestVotes = new Map<string, Omit<ReviewVote, "id" | "value">>();
type Value = ReviewVote["value"];
const voteTap = debounceTaps<Value, ReviewVote>();

/** Notes the counts of the person's votes as the newest seen. */
export function rememberVotes<T extends { votes: ReviewVote[] }>(own: T): T {
  for (const { id, likes, dislikes } of own.votes) {
    newestVotes.set(id, { likes, dislikes });
  }
  return own;
}

/** The person's vote on a post, kept with their other votes there (`own`,
 * under `ownKey`), and the counts with it. Every tap shows at once; the server
 * gets only what the taps leave (`debounceTaps`), and a failed one is taken
 * back. */
export function useVote(
  target: "review" | "question" | "answer",
  post: { id: string; likes: number; dislikes: number },
  ownKey: QueryKey,
  own: { votes: ReviewVote[] } | undefined,
) {
  const client = useQueryClient();
  const errorText = useErrorText();
  const toLogin = useToLogin();
  const put = (vote: ReviewVote) =>
    client.setQueryData<{ votes: ReviewVote[] }>(
      ownKey,
      (mine) =>
        mine && {
          ...mine,
          votes: [...mine.votes.filter((v) => v.id !== vote.id), vote],
        },
    );
  // Moves the post's counts from one vote to another and shows it.
  const show = (
    counts: Pick<ReviewVote, "likes" | "dislikes">,
    was: Value,
    value: Value,
  ) => {
    const count = (side: 1 | -1, n: number) =>
      n - (was === side ? 1 : 0) + (value === side ? 1 : 0);
    put({
      id: post.id,
      value,
      likes: count(1, counts.likes),
      dislikes: count(-1, counts.dislikes),
    });
  };
  const path = `/votes/${target}/${post.id}`;
  const calls = {
    send: (value: Value) =>
      value
        ? api.put<ReviewVote>(path, { value })
        : api.delete<ReviewVote>(path),
    done: (vote: ReviewVote) => {
      rememberVotes({ votes: [vote] });
      // Not known yet: then all of them are asked for.
      if (!client.getQueryData(ownKey)) {
        return void client.invalidateQueries({ queryKey: ownKey });
      }
      put(vote);
    },
    failed: (error: unknown, from: Value) => {
      const shown = client
        .getQueryData<{ votes: ReviewVote[] }>(ownKey)
        ?.votes.find((v) => v.id === post.id);
      if (shown) show(shown, shown.value, from);
      toast.error(errorText(error), { duration: TOAST_MS.error });
    },
  };
  const mine = own?.votes.find((v) => v.id === post.id);
  const value = mine?.value ?? 0;
  const counts = mine ?? newestVotes.get(post.id) ?? post;
  return {
    /** Whether the person's votes are known. */
    known: own !== undefined,
    value,
    likes: counts.likes,
    dislikes: counts.dislikes,
    /** The same vote again takes it back. */
    vote: (next: 1 | -1) => {
      if (!isMember()) return toLogin();
      const to = value === next ? 0 : next;
      // An answer on its way would put the old votes back.
      if (own) void client.cancelQueries({ queryKey: ownKey });
      show(counts, value, to);
      voteTap(`${target}:${post.id}`, value, to, calls);
    },
  };
}

/** What `useVote` gives. */
export type VoteState = ReturnType<typeof useVote>;

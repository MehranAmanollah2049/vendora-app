import {
  keepPreviousData,
  useInfiniteQuery,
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

import { storeKeys, storesPath } from "./keys";
import type { StoreList } from "./params";
import type { StoreCardData, StoreLike, StoreListMeta } from "./types";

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

const isMember = () => readCookie("csrf_token") !== undefined;

// The newest like count this tab has seen per store. The pages are public and
// cached up to a minute, so signing out (which drops the person's own counts)
// must not bring an older one back.
const newestLikes = new Map<string, number>();
const storeLikeTap = debounceTaps<boolean, Omit<StoreLike, "slug">>();

/** A store's like button (PRD §3.23), social only. The pages are the same for
 * everyone and up to a minute old, so a person's own likes come apart, with
 * their counts. Every tap shows at once; the server gets only what the taps
 * leave (`debounceTaps`), and a failed one is taken back. */
export function useStoreLike(store: Pick<StoreCardData, "slug" | "likes">) {
  const { slug } = store;
  const key = storeKeys.likes();
  const client = useQueryClient();
  const errorText = useErrorText();
  const { data } = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const mine = await api.get<Omit<StoreLike, "liked">[]>(
        "/me/store-likes",
        { signal },
      );
      for (const s of mine) newestLikes.set(s.slug, s.likes);
      return mine.map((s): StoreLike => ({ ...s, liked: true }));
    },
    enabled: isMember,
    meta: PERSONAL,
    // Only this person changes them, and that is written here.
    staleTime: Infinity,
  });
  const put = (like: StoreLike) =>
    client.setQueryData<StoreLike[]>(
      key,
      (all) => all && [...all.filter((s) => s.slug !== slug), like],
    );
  const path = `/stores/${slug}/like`;
  const calls = {
    send: (to: boolean) =>
      to
        ? api.put<Omit<StoreLike, "slug">>(path)
        : api.delete<Omit<StoreLike, "slug">>(path),
    done: (now: Omit<StoreLike, "slug">) => {
      newestLikes.set(slug, now.likes);
      // Not known yet: then all of them are asked for.
      if (!client.getQueryData(key)) {
        return void client.invalidateQueries({ queryKey: key });
      }
      put({ slug, ...now });
    },
    failed: (error: unknown, from: boolean) => {
      const shown = client
        .getQueryData<StoreLike[]>(key)
        ?.find((s) => s.slug === slug);
      if (shown && shown.liked !== from) {
        put({ slug, liked: from, likes: shown.likes + (from ? 1 : -1) });
      }
      toast.error(errorText(error), { duration: TOAST_MS.error });
    },
  };
  const own = data?.find((s) => s.slug === slug);
  const liked = own?.liked ?? false;
  const likes = own?.likes ?? newestLikes.get(slug) ?? store.likes;
  return {
    /** Whether the person likes it is known. */
    known: data !== undefined,
    liked,
    likes,
    toggle: () => {
      if (!isMember()) {
        router.push(withReturnTo("/login", here()));
      } else {
        put({ slug, liked: !liked, likes: likes + (liked ? -1 : 1) });
        storeLikeTap(slug, liked, !liked, calls);
      }
    },
  };
}

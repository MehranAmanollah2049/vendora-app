import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { usePathname, useRouter } from "~/i18n/navigation";
import { api, readCookie } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { withProgress } from "~/lib/progress";
import { withReturnTo } from "~/modules/auth/return-to";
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

/** A store's like button (PRD §3.23), social only. The pages are the same for
 * everyone and up to a minute old, so a person's own likes come apart, with
 * their counts. */
export function useStoreLike(store: Pick<StoreCardData, "slug" | "likes">) {
  const { slug } = store;
  const client = useQueryClient();
  const errorText = useErrorText();
  const router = useRouter();
  const pathname = usePathname();
  const { data } = useQuery({
    queryKey: storeKeys.likes(),
    queryFn: async ({ signal }) => {
      const mine = await api.get<Omit<StoreLike, "liked">[]>(
        "/me/store-likes",
        { signal },
      );
      return mine.map((s): StoreLike => ({ ...s, liked: true }));
    },
    enabled: isMember,
    meta: PERSONAL,
    // Only this person changes them, and that is written here.
    staleTime: Infinity,
  });
  const { mutate, isPending } = useMutation({
    mutationFn: (like: boolean) => {
      const path = `/stores/${slug}/like`;
      return withProgress(
        like
          ? api.put<Omit<StoreLike, "slug">>(path)
          : api.delete<Omit<StoreLike, "slug">>(path),
      );
    },
    onSuccess: (now) => {
      const key = storeKeys.likes();
      // Not known yet: then all of them are asked for.
      if (!client.getQueryData(key)) {
        return client.invalidateQueries({ queryKey: key });
      }
      client.setQueryData<StoreLike[]>(key, (all = []) => [
        ...all.filter((s) => s.slug !== slug),
        { slug, ...now },
      ]);
    },
    onError: (error) =>
      toast.error(errorText(error), { duration: TOAST_MS.error }),
  });
  const own = data?.find((s) => s.slug === slug);
  const liked = own?.liked ?? false;
  // The page can be a minute old: after signing out, the count stays the
  // newest one seen, not the page's.
  const [seen, setSeen] = useState(own?.likes);
  if (own && own.likes !== seen) setSeen(own.likes);
  return {
    /** Whether the person likes it is known. */
    known: data !== undefined,
    liked,
    likes: own?.likes ?? seen ?? store.likes,
    toggle: () => {
      if (!isMember()) {
        router.push(withReturnTo("/login", pathname + window.location.search));
      } else if (!isPending) mutate(!liked);
    },
  };
}

import {
  hashKey,
  type QueryKey,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { api, ApiError, readCookie } from "~/lib/api-client";
import { debounceTaps } from "~/lib/debounce-taps";
import { localStore } from "~/lib/local-store";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";
import { useChannel } from "~/modules/realtime/use-channel";

import { storyKeys } from "./keys";
import type {
  Highlight,
  MyStories,
  NewStory,
  OwnHighlight,
  OwnStory,
  StoryComment,
  StoryRing,
  StoryViewer,
} from "./types";

const isMember = () => readCookie("csrf_token") !== undefined;

/** Signing in or out drops the cached rows to ask again (`switchUser`): the
 * old answer stays meanwhile, so a row never closes and reopens (owner,
 * 2026-12-29). Only for the same query: another store's never shows. */
const keepWhileRefetching =
  (key: QueryKey) =>
  <T>(previous: T | undefined, query?: { queryHash: string }) =>
    query?.queryHash === hashKey(key) ? previous : undefined;

/** The home row (PRD §4.26). */
export function useStoryFeed() {
  const queryKey = storyKeys.feed(useLocale());
  return useQuery({
    queryKey,
    placeholderData: keepWhileRefetching(queryKey),
    queryFn: ({ signal }) => api.get<StoryRing[]>("/stories", { signal }),
    // Asked again whenever it shows: the page around it may be cached, the
    // API's answer never is, so a new batch shows at once (owner, 2026-12-31).
    staleTime: 0,
  });
}

/** One store's live stories (the store pages). */
export function useStoreStories(slug: string) {
  const queryKey = storyKeys.store(useLocale(), slug);
  return useQuery({
    queryKey,
    placeholderData: keepWhileRefetching(queryKey),
    queryFn: ({ signal }) =>
      api.get<StoryRing>(`/stores/${slug}/stories`, { signal }),
    staleTime: 0,
  });
}

export function useStoreHighlights(slug: string) {
  const queryKey = storyKeys.highlights(useLocale(), slug);
  return useQuery({
    queryKey,
    placeholderData: keepWhileRefetching(queryKey),
    queryFn: ({ signal }) =>
      api.get<Highlight[]>(`/stores/${slug}/highlights`, { signal }),
    staleTime: 60_000,
  });
}

/** Whether the signed-in person posts stories: a seller, or an admin for
 * Vendora (D26). */
export function useCanPost() {
  const me = useMe();
  const hydrated = useHydrated();
  if (me.data) return !!me.data.storeId || me.data.role === "admin";
  // While the profile loads: what this browser last knew, so a seller's row
  // needn't wait for it (owner, 2026-12-30). Corrected once it comes.
  return me.isPending && hydrated && isMember() && posterStore.read() === "1";
}

const GONE = "vendora:story-gone";

/** Whether a story request failed because the story is gone (past its time,
 * deleted, or a demo reset while the page stayed open). If so the open viewer
 * closes and the rows ask again (owner, 2026-12-30). */
export function storyGone(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 404) return false;
  window.dispatchEvent(new Event(GONE));
  return true;
}

export function useStoryGone(handler: () => void) {
  useEffect(() => {
    window.addEventListener(GONE, handler);
    return () => window.removeEventListener(GONE, handler);
  }, [handler]);
}

/** "1" when this browser's last known profile could post stories. */
const posterStore = localStore("vendora:poster");

// The signed-in person's last answers, so on the next visit the stories row
// opens as soon as a guest's and they refresh behind it (owner, 2026-12-30).
// Emptied on signing out (`forgetStories`).
const mineCache = localStore("vendora:stories-mine");
const ownCache = localStore("vendora:stories-own");
const cached = <T>(store: ReturnType<typeof localStore>): T | undefined => {
  if (typeof window === "undefined" || !isMember()) return undefined;
  try {
    return (JSON.parse(store.read() || "null") as T | null) ?? undefined;
  } catch {
    return undefined;
  }
};
/** Signed out: the next person on this browser starts from nothing. */
export function forgetStories() {
  if (mineCache.read()) mineCache.write("");
  if (ownCache.read()) ownCache.write("");
}

/** Shared with `StoriesOnSignIn`. */
export const ownQuery = (locale: string) => ({
  queryKey: storyKeys.own(locale),
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.get<StoryRing<OwnStory>>("/seller/stories", { signal }),
  meta: PERSONAL,
});

export const mineQuery = {
  queryKey: storyKeys.mine(),
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.get<MyStories>("/me/stories", { signal }),
  meta: PERSONAL,
};

/** The store's own live stories with their counts. A browser that last saw
 * a poster asks while the profile still loads, not after it, so the stories
 * row doesn't wait two requests on a phone (owner, 2026-12-30). */
export function useOwnStories() {
  const canPost = useCanPost();
  const me = useMe();
  useEffect(() => {
    if (me.isPending) return;
    const known = canPost ? "1" : "0";
    if (posterStore.read() !== known) posterStore.write(known);
  }, [me.isPending, canPost]);
  const locale = useLocale();
  const query = useQuery({
    ...ownQuery(locale),
    initialData: () => {
      const last = cached<{ locale: string; ring: StoryRing<OwnStory> }>(
        ownCache,
      );
      return last?.locale === locale ? last.ring : undefined;
    },
    // Shown at once and asked for again.
    initialDataUpdatedAt: 0,
    // Read straight from storage (not rendered), so the request goes out on
    // the first render, with /me, not after hydration (owner, 2026-12-30).
    enabled:
      canPost ||
      (me.isPending &&
        isMember() &&
        typeof window !== "undefined" &&
        posterStore.read() === "1"),
  });
  const ring = query.data;
  useEffect(() => {
    if (ring && isMember()) ownCache.write(JSON.stringify({ locale, ring }));
  }, [ring, locale]);
  return query;
}

export function useOwnHighlights(enabled: boolean) {
  return useQuery({
    queryKey: storyKeys.ownHighlights(),
    queryFn: ({ signal }) =>
      api.get<OwnHighlight[]>("/seller/highlights", { signal }),
    enabled,
    meta: PERSONAL,
  });
}

// What this browser has watched and pressed Shop on: guests' only record of
// seen stories, and the once-per-browser Shop count (PRD §3.24).
const seenStore = localStore("vendora:stories-seen");
const clickedStore = localStore("vendora:stories-clicked");
// Comments this browser liked, and its own id: guests like by device.
// shortcut: a member's likes show only on the browser they liked from; add
// `liked` to GET /me/stories if they should follow the account.
const commentLikesStore = localStore("vendora:comment-likes");
const deviceStore = localStore("vendora:device");
const KEPT = 500;
const idsOf = (text: string | null) => {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
};
const remember = (store: ReturnType<typeof localStore>, id: string) => {
  const ids = idsOf(store.read());
  if (!ids.includes(id))
    store.write(JSON.stringify([id, ...ids].slice(0, KEPT)));
};

/** The person's watched and liked stories: a signed-in person's from their
 * account only (owner, 2026-12-29), a guest's from this browser. `ready`
 * once known (the page ran, the session and its list came), so a row sorted
 * by them never re-sorts (owner). */
export function useMyStories(): MyStories & { ready: boolean } {
  const local = seenStore.useValue((text) => text ?? "[]");
  const hydrated = useHydrated();
  const me = useMe();
  // From the session cookie, so the list is asked for alongside /me on the
  // first render, not after hydration: a signed-in row opens as soon as a
  // guest's (owner, 2026-12-30). What it shows still waits for hydration.
  const member = hydrated && isMember();
  const { data, isPending } = useQuery({
    ...mineQuery,
    enabled: isMember(),
    initialData: () => cached<MyStories>(mineCache),
    // Shown at once and asked for again.
    initialDataUpdatedAt: 0,
  });
  useEffect(() => {
    if (data && isMember()) mineCache.write(JSON.stringify(data));
  }, [data]);
  return {
    seen: member ? (data?.seen ?? []) : idsOf(local),
    liked: data?.liked ?? [],
    // A member's list stands without /me: only an ended session would differ.
    ready: hydrated && (member ? !isPending : !me.isPending),
  };
}

/** Marks a story watched: on the person's account (their list updates at
 * once), or in this browser for a guest. */
export function useMarkSeen() {
  const client = useQueryClient();
  return (id: string) => {
    const asGuest = () => {
      if (idsOf(seenStore.read()).includes(id)) return;
      remember(seenStore, id);
      // Counted for the store too, once per browser (owner, 2027-01-01).
      void api
        .post(`/stories/${id}/guest-view`, undefined, {
          headers: { "X-Device-Id": deviceId() },
        })
        .catch(storyGone);
    };
    if (!isMember()) return asGuest();
    const key = storyKeys.mine();
    if (client.getQueryData<MyStories>(key)?.seen.includes(id)) return;
    client.setQueryData<MyStories>(key, (mine) =>
      mine ? { ...mine, seen: [id, ...mine.seen] } : mine,
    );
    void api.post(`/stories/${id}/view`).catch((error: unknown) => {
      // An old session cookie: the session is over, so it counts as a guest's.
      if (error instanceof ApiError && error.status === 401) asGuest();
      else storyGone(error);
    });
  };
}

/** Counts a Shop press, once per story in this browser. */
export function recordShopClick(id: string) {
  if (idsOf(clickedStore.read()).includes(id)) return;
  remember(clickedStore, id);
  void api.post(`/stories/${id}/click`).catch(storyGone);
}

const storyLikeTap = debounceTaps<boolean>();

/** A like shows at once, on every tap; the server gets only what the taps
 * leave (`debounceTaps`), and a failed one is taken back. */
export function useStoryLike() {
  const client = useQueryClient();
  const key = storyKeys.mine();
  const show = (id: string, liked: boolean) =>
    client.setQueryData<MyStories>(key, (old) => {
      const others = (old?.liked ?? []).filter((x) => x !== id);
      return { seen: old?.seen ?? [], liked: liked ? [id, ...others] : others };
    });
  return (id: string, liked: boolean) => {
    // An answer on its way would put the old likes back.
    void client.cancelQueries({ queryKey: key });
    show(id, liked);
    const path = `/stories/${id}/like`;
    storyLikeTap(id, !liked, liked, {
      send: (to) => (to ? api.put(path) : api.delete(path)),
      done: () =>
        void client.invalidateQueries({ queryKey: storyKeys.ownAll() }),
      failed: (error, from) => {
        show(id, from);
        storyGone(error);
      },
    });
  };
}

const commentsQuery = (id: string) => ({
  queryKey: storyKeys.comments(id),
  queryFn: ({
    pageParam,
    signal,
  }: {
    pageParam: string | null;
    signal: AbortSignal;
  }) =>
    api
      .list<StoryComment, { nextCursor: string | null }>(
        `/stories/${id}/comments${pageParam ? `?cursor=${pageParam}` : ""}`,
        { signal },
      )
      .catch((error: unknown) => {
        storyGone(error);
        throw error;
      }),
  initialPageParam: null as string | null,
  getNextPageParam: (last: { meta: { nextCursor: string | null } }) =>
    last.meta.nextCursor,
});

export function useStoryComments(id: string, enabled: boolean) {
  return useInfiniteQuery({ ...commentsQuery(id), enabled });
}

/** Asks for the story's comments while it plays, so the sheet opens straight
 * into them, with no swap while it rises (owner, 2026-12-30). With none, it
 * already knows the sheet is empty. */
export function usePrefetchComments() {
  const client = useQueryClient();
  return (story: { id: string; commentCount: number }) => {
    const query = commentsQuery(story.id);
    if (client.getQueryData(query.queryKey)) return;
    if (story.commentCount === 0) {
      client.setQueryData(query.queryKey, {
        pages: [{ data: [], meta: { nextCursor: null } }],
        pageParams: [null],
      });
    } else void client.prefetchInfiniteQuery(query);
  };
}

export function useStoryViewers(id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: storyKeys.viewers(id),
    queryFn: ({ pageParam, signal }) =>
      api.list<StoryViewer, { nextCursor: string | null }>(
        `/seller/stories/${id}/viewers${pageParam ? `?cursor=${pageParam}` : ""}`,
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    enabled,
    meta: PERSONAL,
  });
}

/** After anything that changes what the rows show. */
export function useRefreshStories() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: storyKeys.all });
}

/** `data` with story `id` changed by `change`, wherever the story sits (a
 * row of rings, a ring, highlights); untouched parts keep their identity,
 * so nothing else re-renders. */
function patchStory(
  data: unknown,
  id: string,
  change: (story: Record<string, unknown>) => Record<string, unknown>,
): unknown {
  if (Array.isArray(data)) {
    const next = data.map((x) => patchStory(x, id, change));
    return next.some((x, i) => x !== data[i]) ? next : data;
  }
  if (!data || typeof data !== "object") return data;
  const o = data as Record<string, unknown>;
  if (o.id === id && typeof o.commentCount === "number") return change(o);
  if (!Array.isArray(o.stories)) return data;
  const stories = patchStory(o.stories, id, change);
  return stories === o.stories ? data : { ...o, stories };
}

/** Every story query but the lists inside one (comments, viewers). */
const storyQueries = {
  queryKey: storyKeys.all,
  predicate: ({ queryKey }: { queryKey: QueryKey }) =>
    queryKey[1] !== "comments" && queryKey[1] !== "viewers",
};

type StoryCounts = {
  id: string;
  likeCount: number;
  viewCount: number;
  commentCount: number;
};

/**
 * Stories follow what happens live (owner, 2027-01-01; PRD §8.1): a new,
 * edited or deleted story or highlight shows in every open row, and likes,
 * views and comments in every open viewer, sheet and count. Counts come with
 * the event, so a page of rows never asks the API for each view; an open
 * comments or viewers list asks again. `delayMs`: join once the page has
 * settled, so the connection never costs its opening.
 */
export function useLiveStories(delayMs = 0) {
  const client = useQueryClient();
  const [on, setOn] = useState(delayMs === 0);
  useEffect(() => {
    if (on) return;
    const timer = setTimeout(() => setOn(true), delayMs);
    return () => clearTimeout(timer);
  }, [on, delayMs]);
  useChannel(on ? "public-stories" : null, (event, data) => {
    if (event === "stories.updated") {
      void client.invalidateQueries({
        ...storyQueries,
        predicate: (q) => storyQueries.predicate(q) && q.queryKey[1] !== "mine",
      });
    }
    if (event !== "story.updated") return;
    const { id, ...counts } = data as StoryCounts;
    client.setQueriesData(storyQueries, (old: unknown) =>
      patchStory(old, id, (story) => ({
        ...story,
        commentCount: counts.commentCount,
        // Only the store's own stories carry these.
        ...("likeCount" in story && { likeCount: counts.likeCount }),
        ...("viewCount" in story && { viewCount: counts.viewCount }),
      })),
    );
    void client.invalidateQueries({ queryKey: storyKeys.comments(id) });
    void client.invalidateQueries({ queryKey: storyKeys.viewers(id) });
  });
}

export function usePostComment(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (comment: { body: string; parentId?: string }) =>
      api.post<StoryComment>(`/stories/${id}/comments`, comment),
    // The sheet puts the comment in its list itself; here only its count
    // goes up, in place. Refetching every story query instead landed while
    // the new row slid open and the keyboard went down, and moved things:
    // the jump that came "sometimes" (owner, 2026-12-30).
    onSuccess: () =>
      client.setQueriesData(storyQueries, (data: unknown) =>
        patchStory(data, id, (story) => ({
          ...story,
          commentCount: (story.commentCount as number) + 1,
        })),
      ),
  });
}

/** This browser's id, made on first use. */
function deviceId(): string {
  const known = deviceStore.read();
  if (known) return known;
  const made = crypto.randomUUID();
  deviceStore.write(made);
  return made;
}

/** The comments this browser liked. */
export function useLikedComments(): string[] {
  return idsOf(commentLikesStore.useValue((text) => text ?? "[]"));
}

/** Marks a comment liked or not in this browser, before it is sent; says
 * whether that changed anything. */
export function markCommentLike(id: string, liked: boolean): boolean {
  const all = idsOf(commentLikesStore.read());
  if (all.includes(id) === liked) return false;
  const ids = all.filter((x) => x !== id);
  commentLikesStore.write(
    JSON.stringify(liked ? [id, ...ids].slice(0, KEPT) : ids),
  );
  return true;
}

/** Sends a comment like or unlike, guests too; resolves to the new count. */
export async function likeComment(id: string, liked: boolean) {
  const { likeCount } = await api.post<{ likeCount: number }>(
    `/stories/comments/${id}/like`,
    { liked },
    { headers: { "X-Device-Id": deviceId() } },
  );
  return likeCount;
}

export const editComment = (id: string, body: string) =>
  api.patch<StoryComment>(`/stories/comments/${id}`, { body });

export const deleteComment = (id: string) =>
  api.delete(`/stories/comments/${id}`);
export const restoreComment = (id: string) =>
  api.post(`/stories/comments/${id}/restore`);
export const deleteStory = (id: string) => api.delete(`/seller/stories/${id}`);
/** A live story's caption and products (PRD §4.26). */
export const editStory = (
  id: string,
  change: { caption: string; productIds: string[] },
) => api.patch<OwnStory>(`/seller/stories/${id}`, change);
export const postStories = (stories: NewStory[]) =>
  api.post<OwnStory[]>("/seller/stories", { stories });

export const createHighlight = (title: string, storyIds: string[]) =>
  api.post<Pick<OwnHighlight, "id" | "title" | "storyIds">>(
    "/seller/highlights",
    { title, storyIds },
  );
/** A picked cover file is uploaded first, as a store logo is. */
export const updateHighlight = async (
  id: string,
  {
    coverFile,
    ...patch
  }: {
    title?: string;
    storyIds?: string[];
    coverId?: string | null;
    coverImage?: string | null;
    coverFile?: File;
  },
) =>
  api.patch<OwnHighlight>(`/seller/highlights/${id}`, {
    ...patch,
    ...(coverFile && {
      coverImage: (
        await api.upload<{ url: string }>(
          "/uploads/images?kind=logo",
          coverFile,
        )
      ).url,
    }),
  });
export const deleteHighlight = (id: string) =>
  api.delete(`/seller/highlights/${id}`);

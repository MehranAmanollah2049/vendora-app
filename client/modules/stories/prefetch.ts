import { dehydrate } from "@tanstack/react-query";

import type { Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import { makeQueryClient } from "~/lib/query-client";

import { storyKeys } from "./keys";
import type { Highlight, StoryRing } from "./types";

/** For a stores page rendered on the server: the stories row, or one
 * store's stories and highlights, so they show with the page and never
 * load in after it (owner, 2026-12-29). Without an answer the browser asks. */
export async function prefetchStories(locale: Locale, slug?: string) {
  const client = makeQueryClient();
  if (slug) {
    const [ring, highlights] = await Promise.all([
      fetchPublic<StoryRing>(`/stores/${slug}/stories`, locale),
      fetchPublic<Highlight[]>(`/stores/${slug}/highlights`, locale),
    ]);
    if (ring) client.setQueryData(storyKeys.store(locale, slug), ring);
    if (highlights)
      client.setQueryData(storyKeys.highlights(locale, slug), highlights);
  } else {
    const feed = await fetchPublic<StoryRing[]>("/stories", locale);
    if (feed) client.setQueryData(storyKeys.feed(locale), feed);
  }
  return dehydrate(client);
}

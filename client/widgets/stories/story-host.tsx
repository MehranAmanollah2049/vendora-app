"use client";

import { useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { resumeAt } from "~/modules/stories/order";
import { preloadStory } from "~/modules/stories/preload";
import {
  useMyStories,
  useRefreshStories,
  useStoryGone,
} from "~/modules/stories/queries";
import type { StoryRing } from "~/modules/stories/types";

import { StoryViewer } from "./story-viewer";

/** A ring with its own URL key: a highlight's id instead of the store. */
export type HostRing = StoryRing & { key?: string };

/**
 * Opens the viewer from a row of rings, with `?<param>=<slug>` in the URL so
 * Back closes it (PRD §4.26). `rings` are the stores in the row's order; the
 * viewer keeps the order it opened with. It opens at once, with no loading
 * state (owner, 2026-12-29); its first story starts loading as it does.
 */
export function useStoryHost(rings: HostRing[] | undefined, param = "story") {
  const [slug, setSlug] = useQueryState(param);
  const { seen } = useMyStories();
  const pushed = useRef(false);
  const [order, setOrder] = useState<HostRing[] | null>(null);
  const [opening, setOpening] = useState(0);
  // A shared `?story=` link: the viewer portals into the page, so it opens
  // once the page runs in the browser, never in the server render.
  const hydrated = useHydrated();

  const open = (key: string, sequence = rings ?? []) => {
    const ring = sequence.find((r) => keyOf(r) === key);
    if (!ring) return;
    const first = param === "story" ? resumeAt(ring, seen) : 0;
    void preloadStory(ring.stories[first]);
    setOrder(sequence);
    setOpening((n) => n + 1);
    pushed.current = true;
    void setSlug(key, { history: "push" });
  };
  // Closed by Back: the next close has no entry of its own to go back from.
  useEffect(() => {
    if (!slug) pushed.current = false;
  }, [slug]);

  const close = () => {
    setOrder(null);
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else void setSlug(null, { history: "replace" });
  };

  // The order it opened with, each ring as it now is (an edited story shows
  // its new caption; owner, 2026-12-30); one gone from the row stays.
  const sequence = order
    ? order.map((o) => rings?.find((r) => keyOf(r) === keyOf(o)) ?? o)
    : (rings ?? []);
  const start = slug ? sequence.findIndex((r) => keyOf(r) === slug) : -1;
  // A story the open viewer shows is gone (e.g. a demo reset while the page
  // stayed open): the rows ask again, and the viewer closes with a note.
  const t = useT("stories");
  const refresh = useRefreshStories();
  useStoryGone(() => {
    void refresh();
    if (start === -1) return;
    close();
    toast.error(t("storyGone"));
  });
  const viewer =
    start === -1 || !hydrated ? null : (
      <StoryViewer
        // A new opening starts fresh; changing store keeps it.
        key={opening}
        rings={sequence}
        start={start}
        fromStart={param !== "story"}
        onStoreChange={(ring) => {
          if (keyOf(ring) !== slug)
            void setSlug(keyOf(ring), { history: "replace" });
        }}
        onClose={close}
      />
    );
  return { open, viewer, openSlug: slug };
}

/** A ring's URL key: its store, or a highlight's id. */
const keyOf = (ring: HostRing) => ring.key ?? ring.store.slug;

"use client";

import { useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { resumeAt } from "~/modules/stories/order";
import { preloadStory } from "~/modules/stories/preload";
import { useMyStories } from "~/modules/stories/queries";
import type { StoryRing } from "~/modules/stories/types";

import { StoryViewer } from "./story-viewer";

/** A ring with its own URL key: a highlight's id instead of the store. */
export type HostRing = StoryRing & { key?: string };

/**
 * Opens the viewer from a row of rings, with `?<param>=<slug>` in the URL so
 * Back closes it (PRD §4.26). `rings` are the stores in the row's order; the
 * viewer keeps the order it opened with. As on Instagram, a pressed ring turns
 * (`loading` is its key) until its first story has loaded, then it opens.
 */
export function useStoryHost(rings: HostRing[] | undefined, param = "story") {
  const [slug, setSlug] = useQueryState(param);
  const { seen } = useMyStories();
  const pushed = useRef(false);
  const [order, setOrder] = useState<HostRing[] | null>(null);
  const [opening, setOpening] = useState(0);
  const [loading, setLoading] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  // A shared `?story=` link: the viewer portals into the page, so it opens
  // once the page runs in the browser, never in the server render.
  const hydrated = useHydrated();

  const open = (key: string, sequence = rings ?? []) => {
    const ring = sequence.find((r) => keyOf(r) === key);
    if (!ring) return;
    latest.current = key;
    setLoading(key);
    const first = param === "story" ? resumeAt(ring, seen) : 0;
    void preloadStory(ring.stories[first]).then(() => {
      // Another ring pressed meanwhile wins.
      if (latest.current !== key) return;
      latest.current = null;
      setLoading(null);
      setOrder(sequence);
      setOpening((n) => n + 1);
      pushed.current = true;
      void setSlug(key, { history: "push" });
    });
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

  const sequence = order ?? rings ?? [];
  const start = slug ? sequence.findIndex((r) => keyOf(r) === slug) : -1;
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
  return { open, viewer, openSlug: slug, loading };
}

/** A ring's URL key: its store, or a highlight's id. */
const keyOf = (ring: HostRing) => ring.key ?? ring.store.slug;

"use client";

import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  ViewTransition,
  type ReactNode,
} from "react";

import { useMediaQuery } from "~/hooks/use-media-query";
import {
  committed,
  canSlide,
  MOTION,
  hasNavigation,
  onPopState,
  onScroll,
  onTouchStart,
  shownPage,
  watchTransitions,
} from "~/lib/page-slide";

/** Native-app page slides and swipe back on phones (`lib/page-slide.ts`). */
export function PageSlide({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const shown = useSyncExternalStore(
    shownPage.subscribe,
    shownPage.get,
    shownPage.get,
  );
  const slides = useMediaQuery(MOTION) === true && hasNavigation();
  // On only for the commit that changes the page, however it was started,
  // and off again right after it: nothing else inside (filters, data,
  // late content) starts a transition.
  const changing = slides && pathname !== shown;

  useLayoutEffect(() => committed(pathname), [pathname]);

  useEffect(() => {
    // The pages' scroll is put back from `lib/page-slide` on phones.
    if (canSlide()) history.scrollRestoration = "manual";
    // Captures, to run before the router's own popstate listener.
    window.addEventListener("popstate", onPopState, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    const unwatch = watchTransitions();
    return () => {
      unwatch();
      history.scrollRestoration = "auto";
      window.removeEventListener("popstate", onPopState, true);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("touchstart", onTouchStart);
    };
  }, []);

  return (
    <ViewTransition
      update={changing ? "auto" : "none"}
      enter="none"
      exit="none"
      share="none"
    >
      {/* Its own snapshot is turned off in globals.css: the whole screen
          (the root) slides, so a scrolled page and its bars move as one. */}
      <div className="page-slide flex flex-1 flex-col">{children}</div>
      {/* React drops the slide when the two pages are the same size (short
          pages, skeletons); one more element in the boundary counts as a
          change, so every page change slides. Gone the render after. */}
      {changing && <span hidden />}
    </ViewTransition>
  );
}

"use client";

import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  ViewTransition,
  type ReactNode,
} from "react";

import { committed, onClick, onPopState, onTouchStart } from "~/lib/page-slide";

/** Native-app page slides and swipe back on phones (`lib/page-slide.ts`). */
export function PageSlide({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useLayoutEffect(() => committed(pathname), [pathname]);

  useEffect(() => {
    // Captures, to run before the router's own popstate listener.
    window.addEventListener("popstate", onPopState, true);
    // Bubbles on window, after React's click handling on the document.
    window.addEventListener("click", onClick);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      window.removeEventListener("popstate", onPopState, true);
      window.removeEventListener("click", onClick);
      document.removeEventListener("touchstart", onTouchStart);
    };
  }, []);

  return (
    <ViewTransition
      update={{ "page-forward": "auto", "page-back": "auto", default: "none" }}
      enter="none"
      exit="none"
      share="none"
    >
      {/* Its own snapshot is turned off in globals.css: the whole screen
          (the root) slides, so a scrolled page and its bars move as one. */}
      <div className="page-slide flex flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}

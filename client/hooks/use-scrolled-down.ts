"use client";

import { useEffect, useState } from "react";

/** Below this, small moves are a hand resting on the wheel, not a scroll. */
const JITTER = 8;

/**
 * Whether the page was last scrolled down, past `offset` pixels from the
 * top. Scrolling up, or back within `offset` of the top, turns it off: the
 * headers fold away while reading on and come back when going back. With
 * `untilEnd`, reaching the page's end turns it off too.
 */
export function useScrolledDown(offset: number, untilEnd = false): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const end =
        untilEnd &&
        y + window.innerHeight >= document.documentElement.scrollHeight - 1;
      if (y <= offset || end) setDown(false);
      else if (Math.abs(y - last) < JITTER) return;
      else setDown(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [offset, untilEnd]);
  return down;
}

"use client";

import { useEffect, useState } from "react";

/** Below this, small moves are a hand resting on the wheel, not a scroll. */
const JITTER = 8;

/**
 * Whether the page was last scrolled down, past `offset` pixels from the
 * top. Scrolling up, or back within `offset` of the top, turns it off: the
 * headers fold away while reading on and come back when going back.
 */
export function useScrolledDown(offset: number): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y <= offset) setDown(false);
      else if (Math.abs(y - last) < JITTER) return;
      else setDown(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [offset]);
  return down;
}

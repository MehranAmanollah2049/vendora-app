"use client";

import { useEffect } from "react";

import { HeadScript } from "./head-script";

declare global {
  interface Window {
    /** The last button pressed before React ran. */
    earlyClick?: HTMLElement | null;
    endEarlyClicks?: () => void;
  }
}

const CODE = `(function(){function keep(e){window.earlyClick=e.target.closest&&e.target.closest("button")}document.addEventListener("click",keep,true);window.endEarlyClicks=function(){document.removeEventListener("click",keep,true)}})()`;

/** Buttons in the static HTML look ready before React runs, so a press that
 * early isn't lost: it is done again once they work (owner, 2026-12-19). */
export function EarlyClicks() {
  useEffect(() => {
    const button = window.earlyClick;
    window.endEarlyClicks?.();
    window.earlyClick = null;
    if (button?.isConnected) button.click();
  }, []);
  return <HeadScript code={CODE} />;
}

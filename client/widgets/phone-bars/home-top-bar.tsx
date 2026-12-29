"use client";

import { useEffect, useState } from "react";

import { Logo } from "~/components/logo";
import { useScrolledDown } from "~/hooks/use-scrolled-down";
import { SearchBox } from "~/widgets/search/search-box";
import { DeliveryPlace } from "~/widgets/site-header/delivery-place";

import { LanguageAndBell, NARROW } from "./language-and-bell";

/** The phone home page's top bar (board `MobileHome`): logo, location,
 * language and bell, with the search field below. While scrolling down the
 * bar slides up under a strip the size of the status bar's, so only the
 * search field stays (back on the way up). A transform, as in `SiteHeader`,
 * and the bar keeps its height in the page: the strip it frees is
 * see-through. */
export function HomeTopBar() {
  const down = useScrolledDown(54);
  // Its bottom line shows only once the page moves (owner, 2026-12-29).
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div
      data-down={down || undefined}
      className="group/bar pointer-events-none sticky top-0 z-30 h-[calc(123px+env(safe-area-inset-top))] md:hidden"
    >
      <div
        aria-hidden
        className="bg-background pointer-events-auto absolute inset-x-0 top-0 z-10 h-[calc(12px+env(safe-area-inset-top))]"
      />
      <div
        data-scrolled={scrolled || undefined}
        className="bg-background data-scrolled:border-border pointer-events-auto flex flex-col gap-2.5 border-b border-transparent px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-3 transition-[transform,translate,border-color] duration-350 ease-[cubic-bezier(0.4,0,0.2,1)] group-data-down/bar:not-focus-within:-translate-y-[54px] motion-reduce:transition-none"
      >
        <div className="flex h-11 items-center">
          <Logo size={28} />
          <div className="ms-auto -me-2 flex">
            <DeliveryPlace as="icon" className={NARROW} />
            <LanguageAndBell />
          </div>
        </div>
        <SearchBox
          as="field"
          full
          className="h-11 gap-2 rounded-lg px-3 text-sm"
        />
      </div>
    </div>
  );
}

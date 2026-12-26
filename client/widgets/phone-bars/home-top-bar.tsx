"use client";

import { Logo } from "~/components/logo";
import { useScrolledDown } from "~/hooks/use-scrolled-down";
import { SearchBox } from "~/widgets/search/search-box";
import { DeliveryPlace } from "~/widgets/site-header/delivery-place";

import { LanguageAndBell, NARROW } from "./language-and-bell";

/** The phone home page's top bar (board `MobileHome`): logo, location,
 * language and bell, with the search field below. The top row folds away
 * while scrolling down and comes back on the way up; the bar keeps its
 * height in the page (see `SiteHeader`), the strip it frees is see-through. */
export function HomeTopBar() {
  const down = useScrolledDown(54);
  return (
    <div
      data-down={down || undefined}
      className="group/bar pointer-events-none sticky top-0 z-30 h-[calc(123px+env(safe-area-inset-top))] md:hidden"
    >
      <div className="bg-background border-border pointer-events-auto flex flex-col border-b px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-3">
        <div className="grid grid-rows-[1fr] transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-down/bar:not-focus-within:grid-rows-[0fr] motion-reduce:transition-none">
          <div className="min-h-0 overflow-hidden">
            <div className="mb-2.5 flex h-11 items-center">
              <Logo size={28} />
              <div className="ms-auto -me-2 flex">
                <DeliveryPlace as="icon" className={NARROW} />
                <LanguageAndBell />
              </div>
            </div>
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

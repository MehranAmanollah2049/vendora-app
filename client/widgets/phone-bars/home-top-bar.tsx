"use client";

import { Logo } from "~/components/logo";
import { SearchBox } from "~/widgets/search/search-box";
import { DeliveryPlace } from "~/widgets/site-header/delivery-place";

import { LanguageAndBell, NARROW } from "./language-and-bell";

/** The phone home page's top bar (board `MobileHome`): logo, location,
 * language and bell, with the search field below. */
export function HomeTopBar() {
  return (
    <div className="bg-background border-border sticky top-0 z-30 flex flex-col gap-2.5 border-b px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-3 md:hidden">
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
  );
}

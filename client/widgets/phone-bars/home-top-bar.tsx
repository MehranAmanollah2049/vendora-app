"use client";

import { LanguageButton } from "~/components/language-button";
import { Logo } from "~/components/logo";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useSaveLocale } from "~/modules/auth/queries";
import { SearchBox } from "~/widgets/search/search-box";
import { DeliveryPlace } from "~/widgets/site-header/delivery-place";
import { NotificationsMenu } from "~/widgets/site-header/notifications-menu";

/** 36px wide, so the three sit tightly together (PRD §14.4). */
const NARROW = "w-9 before:inset-x-0 [&>[data-ripple]]:inset-x-0";

/** The phone home page's top bar (board `MobileHome`): logo, location,
 * language and bell, with the search field below. */
export function HomeTopBar() {
  const saveLocale = useSaveLocale();
  return (
    <div className="bg-background border-border sticky top-0 z-30 flex flex-col gap-2.5 border-b px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-3 md:hidden">
      <div className="flex h-11 items-center">
        <Logo size={28} />
        <div className="ms-auto -me-2 flex">
          <DeliveryPlace as="icon" className={NARROW} />
          <LanguageButton as="sheet" className={NARROW} onPick={saveLocale} />
          <ByViewer
            className="flex"
            member={() => <NotificationsMenu as="sheet" className={NARROW} />}
          />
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

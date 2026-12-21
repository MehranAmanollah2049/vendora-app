"use client";

import { LanguageButton } from "~/components/language-button";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useSaveLocale } from "~/modules/auth/queries";
import { NotificationsMenu } from "~/widgets/site-header/notifications-menu";

/** 36px wide, so the bar's buttons sit tightly together (PRD §14.4). */
export const NARROW = "w-9 before:inset-x-0 [&>[data-ripple]]:inset-x-0";

/** The end of a phone's top bar: the language and, signed in, the bell. */
export function LanguageAndBell() {
  const saveLocale = useSaveLocale();
  return (
    <>
      <LanguageButton as="sheet" className={NARROW} onPick={saveLocale} />
      <ByViewer
        className="flex"
        member={() => <NotificationsMenu as="sheet" className={NARROW} />}
      />
    </>
  );
}

"use client";

import { Location01Icon, Notification01Icon } from "@hugeicons/core-free-icons";

import { LanguageButton } from "~/components/language-button";
import { Logo } from "~/components/logo";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useSaveLocale } from "~/modules/auth/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { SearchForm } from "~/widgets/site-header/search-form";

/** 36px wide, so the three sit tightly together (PRD §14.4). */
const NARROW = "w-9 before:inset-x-0 [&>[data-ripple]]:inset-x-0";
const ICON_LINK = cn(buttonVariants({ variant: "icon" }), NARROW);

/** The phone home page's top bar (board `MobileHome`): logo, location,
 * language and bell, with the search field below. */
export function HomeTopBar() {
  const t = useT("shell");
  const saveLocale = useSaveLocale();
  return (
    <div className="bg-background border-border sticky top-0 z-30 flex flex-col gap-2.5 border-b px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-3 md:hidden">
      <div className="flex h-11 items-center">
        <Logo size={28} />
        <div className="ms-auto -me-2 flex">
          {/* Opens the address sheet once it exists (task 2C). */}
          <Link
            href="/account/addresses"
            aria-label={t("chooseAddress")}
            className={ICON_LINK}
          >
            <Ripple />
            <Icon icon={Location01Icon} />
          </Link>
          <LanguageButton as="sheet" className={NARROW} onPick={saveLocale} />
          <ByViewer
            className="flex"
            loading={
              <span className="grid h-11 w-9 place-items-center">
                <Skeleton className="size-8 rounded-lg" />
              </span>
            }
            member={() => (
              <Link
                href="/account/notifications"
                aria-label={t("notifications")}
                className={ICON_LINK}
              >
                <Ripple />
                <Icon icon={Notification01Icon} />
              </Link>
            )}
          />
        </div>
      </div>
      <SearchForm className="h-11 gap-2 rounded-lg px-3 text-base [&_input]:placeholder:text-sm" />
    </div>
  );
}

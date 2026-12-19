"use client";

import { Location01Icon, Notification01Icon } from "@hugeicons/core-free-icons";

import { LanguageButton } from "~/components/language-button";
import { Logo } from "~/components/logo";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useMe, useSaveLocale } from "~/modules/auth/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { SearchForm } from "~/widgets/site-header/search-form";

/** 36px wide, so the three sit tightly together (PRD §14.4). */
const NARROW = "w-9 before:inset-x-0";
const ICON_LINK = cn(buttonVariants({ variant: "icon" }), NARROW);

/** The phone home page's top bar (board `MobileHome`): logo, location,
 * language and bell, with the search field below. */
export function HomeTopBar() {
  const t = useT("shell");
  const me = useMe();
  const saveLocale = useSaveLocale();
  return (
    <div className="bg-background border-border sticky top-0 z-30 flex flex-col gap-2.5 border-b px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-3 md:hidden">
      <div className="flex h-11 items-center">
        <Logo size={28} />
        {me.isPending ? (
          <div className="ms-auto flex gap-2">
            <Skeleton className="size-7 rounded-md" />
            <Skeleton className="size-7 rounded-md" />
          </div>
        ) : (
          <div className="animate-in fade-in-0 ms-auto -me-2 flex duration-200">
            {/* Opens the address sheet once it exists (task 2C). */}
            <Link
              href="/account/addresses"
              aria-label={t("chooseAddress")}
              className={ICON_LINK}
            >
              <Icon icon={Location01Icon} />
            </Link>
            <LanguageButton as="sheet" className={NARROW} onPick={saveLocale} />
            {me.data && (
              <Link
                href="/account/notifications"
                aria-label={t("notifications")}
                className={ICON_LINK}
              >
                <Icon icon={Notification01Icon} />
              </Link>
            )}
          </div>
        )}
      </div>
      <SearchForm className="h-11 gap-2 rounded-lg px-3 text-base [&_input]:placeholder:text-sm" />
    </div>
  );
}

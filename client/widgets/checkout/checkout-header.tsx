"use client";

import { LanguageButton } from "~/components/language-button";
import { Logo } from "~/components/logo";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useSaveLocale } from "~/modules/auth/queries";
import { SearchBox } from "~/widgets/search/search-box";
import { NotificationsMenu } from "~/widgets/site-header/notifications-menu";

import { StepBar, type Step } from "./step-bar";

/** The checkout and result pages' minimal header (PRD §12.5): logo · step bar
 * · search, language and, signed in, the bell. `children` is the phone's own
 * top bar. */
export function CheckoutHeader({
  step,
  children,
}: {
  step: Step | "done";
  children: React.ReactNode;
}) {
  const t = useT();
  const saveLocale = useSaveLocale();
  return (
    <header className="bg-background border-border max-md:sticky max-md:top-0 max-md:z-30 max-md:pt-[env(safe-area-inset-top)] md:border-b">
      <div className="mx-auto max-w-[1320px] items-center gap-6 md:grid md:h-19 md:grid-cols-[auto_minmax(0,1fr)_auto] md:px-6 lg:grid-cols-[200px_minmax(0,1fr)_200px]">
        <Link
          href="/"
          aria-label={t("shell.homeLabel")}
          className="focus-visible:ring-ring flex w-max rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4 max-md:hidden"
        >
          <Logo size={32} />
        </Link>
        {children}
        <StepBar current={step} className="md:mb-0 md:max-w-[620px]" />
        <div className="flex items-center justify-self-end max-md:hidden">
          <SearchBox as="icon" />
          <LanguageButton as="header" onPick={saveLocale} />
          <ByViewer
            className="flex"
            member={() => <NotificationsMenu as="popover" className="ms-1" />}
          />
        </div>
      </div>
    </header>
  );
}

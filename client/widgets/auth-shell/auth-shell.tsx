import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { LanguageButton } from "~/components/language-button";
import { Logo } from "~/components/logo";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { Icon } from "~/ui/icon";

import { StorePanel } from "./store-panel";

/**
 * The frame of every auth page (PRD §12.9). Desktop: the store panel and the
 * form side, one screen tall, the page never scrolls. Phones and tablets: the
 * logo row, then the screen with its button bar at the bottom.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  const t = useT("auth");
  return (
    <div
      data-auth-shell
      className="bg-background h-dvh overflow-hidden lg:grid lg:grid-cols-2"
    >
      <StorePanel />
      <div className="flex h-dvh min-w-0 flex-col pt-[env(safe-area-inset-top)] lg:overflow-y-auto">
        <header className="flex h-16 shrink-0 items-center justify-between ps-4 pe-1.5 lg:h-14 lg:ps-8 lg:pe-4 lg:pt-2">
          <Link
            href="/"
            aria-label={t("panel.home")}
            className="focus-visible:ring-ring flex rounded-lg outline-none focus-visible:ring-2 lg:hidden"
          >
            <Logo size={28} />
          </Link>
          <Link
            href="/"
            className="group text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-0.5 rounded-sm text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 max-lg:hidden"
          >
            <Icon
              icon={ArrowLeft01Icon}
              size={16}
              flip
              className="transition-transform duration-300 group-hover:-translate-x-[3px] rtl:group-hover:translate-x-[3px]"
            />
            {t("backToStore")}
          </Link>
          <div className="lg:hidden">
            <LanguageButton as="sheet" />
          </div>
          <div className="max-lg:hidden">
            <LanguageButton as="menu" />
          </div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col lg:m-auto lg:min-h-fit lg:w-[400px] lg:flex-none lg:pt-2 lg:pb-10">
          {children}
        </main>
      </div>
    </div>
  );
}

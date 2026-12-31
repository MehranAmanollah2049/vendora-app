"use client";

import {
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";

import { Link } from "~/i18n/navigation";
import { stripLocale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { markBack } from "~/lib/page-slide";
import { AUTH_PAGES } from "~/modules/auth/return-to";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

const isAuthPage = (path: string) => AUTH_PAGES.includes(path.split("?")[0]!);

/** How many steps back the latest earlier page `to` accepts is, 0 for none.
 * It never goes back past a sign-in page once signed in: those would only
 * lead here again.
 * shortcut: without the Navigation API (Safari before 26.2, Firefox before 147)
 * it goes to `href`; keep our own list if that bothers people. */
export function stepsBack(to: (path: string) => boolean): number {
  const { navigation } = window as Partial<Pick<Window, "navigation">>;
  const entries = navigation?.entries() ?? [];
  const at = navigation?.currentEntry?.index ?? 0;
  const pathOf = (url: string) => {
    const { pathname, search } = new URL(url);
    return stripLocale(pathname) + search;
  };
  const onAuthPage = isAuthPage(pathOf(window.location.href));
  for (let i = at - 1; i >= 0; i--) {
    const url = entries[i]?.url;
    if (!url) return 0;
    const path = pathOf(url);
    if (isAuthPage(path) && !onAuthPage) return 0;
    if (to(path)) return at - i;
  }
  return 0;
}

/** The back arrow (PRD §14.4): to the page the visitor came from, filters and
 * scroll position included; `href`, the page above, when they came straight
 * here. `to` picks which earlier page counts (the product page's × skips the
 * products opened from it). */
export function BackButton({
  href,
  long = false,
  close = false,
  to = () => true,
  className,
}: {
  href: string;
  /** The arrow with a tail, on the sign-in pages. */
  long?: boolean;
  /** A cross, on the product page. */
  close?: boolean;
  /** Which earlier page (path without the locale, with the query) to go
   * back to; the page just before by default. */
  to?: (path: string) => boolean;
  className?: string;
}) {
  const t = useT("common");
  return (
    <Link
      href={href}
      aria-label={t(close ? "close" : "back")}
      onClick={(event) => {
        // A new tab starts at the page above.
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        const steps = stepsBack(to);
        // Slides back on phones, also when it goes to `href`.
        if (!steps) return markBack();
        event.preventDefault();
        window.history.go(-steps);
      }}
      className={buttonVariants({ variant: "icon", className })}
    >
      <Ripple />
      <Icon
        icon={close ? Cancel01Icon : long ? ArrowLeft02Icon : ArrowLeft01Icon}
        size={long ? undefined : 22}
        flip={!close}
      />
    </Link>
  );
}

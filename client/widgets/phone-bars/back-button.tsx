"use client";

import {
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";

import { Link, useRouter } from "~/i18n/navigation";
import { stripLocale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { AUTH_PAGES } from "~/modules/auth/return-to";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

const isAuthPage = (url: string) =>
  AUTH_PAGES.includes(stripLocale(new URL(url).pathname));

/** Whether the page before this one is ours to go back to. Once signed in, the
 * sign-in pages before it aren't: they would only lead here again.
 * shortcut: without the Navigation API (Safari before 26.2, Firefox before 147)
 * it goes to the parent page; keep our own list if that bothers people. */
function canGoBack(): boolean {
  const { navigation } = window as Partial<Pick<Window, "navigation">>;
  const at = navigation?.currentEntry?.index ?? 0;
  const before = navigation?.entries()[at - 1]?.url;
  return !!before && (!isAuthPage(before) || isAuthPage(window.location.href));
}

/** The back arrow (PRD §14.4): to the page the visitor came from, filters and
 * scroll position included; `href`, the page above, when they came straight
 * here. */
export function BackButton({
  href,
  long = false,
  close = false,
  className,
}: {
  href: string;
  /** The arrow with a tail, on the sign-in pages. */
  long?: boolean;
  /** A cross, on the product page. */
  close?: boolean;
  className?: string;
}) {
  const t = useT("common");
  const router = useRouter();
  return (
    <Link
      href={href}
      aria-label={t(close ? "close" : "back")}
      onClick={(event) => {
        // A new tab starts at the page above.
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (!canGoBack()) return;
        event.preventDefault();
        router.back();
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

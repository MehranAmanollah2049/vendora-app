"use client";

import { ShoppingCart01Icon } from "@hugeicons/core-free-icons";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { SearchBox } from "~/widgets/search/search-box";

import { LanguageAndBell, NARROW } from "./language-and-bell";

/** The end of the phone bar on pages without the tab bar: search, cart,
 * language and, signed in, the bell. */
export function PageActions() {
  const t = useT("shell");
  return (
    <>
      <SearchBox as="icon" full className={NARROW} />
      <Link
        href="/cart"
        aria-label={t("cart")}
        className={buttonVariants({ variant: "icon", className: NARROW })}
      >
        <Ripple />
        <Icon icon={ShoppingCart01Icon} size={21} />
      </Link>
      <LanguageAndBell />
    </>
  );
}

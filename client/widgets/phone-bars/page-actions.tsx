"use client";

import { ShoppingCart01Icon } from "@hugeicons/core-free-icons";

import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { CartBadge } from "~/modules/cart/components/cart-badge";
import { badgeCount, useCart } from "~/modules/cart/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { SearchBox } from "~/widgets/search/search-box";

import { LanguageAndBell, NARROW } from "./language-and-bell";

/** The end of the phone bar on pages without the tab bar: search, cart,
 * language and, signed in, the bell. */
export function PageActions() {
  const t = useT("shell");
  const count = badgeCount(useCart().cart);
  return (
    <>
      <SearchBox as="icon" full className={NARROW} />
      <Link
        href="/cart"
        aria-label={count > 0 ? t("cartWith", { count }) : t("cart")}
        className={buttonVariants({ variant: "icon", className: NARROW })}
      >
        <Ripple />
        <Icon icon={ShoppingCart01Icon} size={21} />
        <CartBadge className="end-1 top-1" />
      </Link>
      <LanguageAndBell />
    </>
  );
}

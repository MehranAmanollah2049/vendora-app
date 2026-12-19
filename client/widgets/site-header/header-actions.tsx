"use client";

import {
  LoginCircle01Icon,
  Notification01Icon,
  ShoppingCart01Icon,
} from "@hugeicons/core-free-icons";

import { LanguageButton } from "~/components/language-button";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useMe, useSaveLocale } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";

import { AccountMenu } from "./account-menu";

/** The end side of row 1. Hidden (its space kept) until we know who is
 * signed in, so nothing swaps in front of the user. */
export function HeaderActions() {
  const t = useT("shell");
  const pathname = usePathname();
  const me = useMe();
  const saveLocale = useSaveLocale();
  return (
    <div
      className={cn(
        "ms-auto flex shrink-0 items-center gap-1 transition-opacity duration-200",
        me.isPending && "invisible opacity-0",
      )}
    >
      <LanguageButton as="header" onPick={saveLocale} />
      {me.data ? (
        <>
          {/* Opens the notifications popover once it exists (task 2B). */}
          <Link
            href="/account/notifications"
            aria-label={t("notifications")}
            className={buttonVariants({ variant: "icon" })}
          >
            <Icon icon={Notification01Icon} />
          </Link>
          <AccountMenu user={me.data} />
        </>
      ) : (
        <Link
          href={withReturnTo("/login", pathname)}
          aria-label={t("signInLabel")}
          className={cn(
            buttonVariants(),
            "group mx-1 h-10 ps-3.5 font-semibold",
          )}
        >
          <Icon
            icon={LoginCircle01Icon}
            size={18}
            flip
            className="[&>path:last-child]:transition-transform [&>path:last-child]:duration-200 group-hover:[&>path:last-child]:translate-x-0.5"
          />
          {t("signIn")}
        </Link>
      )}
      <Link
        href="/cart"
        aria-label={t("cart")}
        className={buttonVariants({ variant: "icon" })}
      >
        <Icon icon={ShoppingCart01Icon} size={21} />
      </Link>
    </div>
  );
}

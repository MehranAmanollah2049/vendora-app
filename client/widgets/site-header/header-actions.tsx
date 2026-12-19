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
import { Skeleton } from "~/ui/skeleton";

import { AccountMenu } from "./account-menu";

/** The end side of row 1. All skeleton until we know who is signed in: the
 * two states differ in width, so a part shown early would move. */
export function HeaderActions() {
  const t = useT("shell");
  const pathname = usePathname();
  const me = useMe();
  const saveLocale = useSaveLocale();
  if (me.isPending) {
    return (
      <div className="ms-auto flex h-11 shrink-0 items-center gap-2 pe-1">
        <Skeleton className="h-9 w-14 rounded-lg" />
        <Skeleton className="h-9 w-24 rounded-lg" />
        <Skeleton className="size-9 rounded-lg" />
      </div>
    );
  }
  return (
    <div className="animate-in fade-in-0 ms-auto flex shrink-0 items-center gap-1 duration-200">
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

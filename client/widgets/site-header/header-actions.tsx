"use client";

import {
  LoginCircle01Icon,
  ShoppingCart01Icon,
} from "@hugeicons/core-free-icons";

import { LanguageButton } from "~/components/language-button";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useSaveLocale } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { AccountMenu } from "./account-menu";
import { NotificationsMenu } from "./notifications-menu";

/** The end side of row 1. Nothing stands in for the bell and the account
 * button while they load, so each part brings its own gap (`ms-`, `mx-`). */
export function HeaderActions() {
  const t = useT("shell");
  const pathname = usePathname();
  const saveLocale = useSaveLocale();
  return (
    <div className="ms-auto flex shrink-0 items-center">
      <LanguageButton as="header" onPick={saveLocale} />
      <ByViewer
        className="flex items-center"
        guest={
          <Link
            href={withReturnTo("/login", pathname)}
            aria-label={t("signInLabel")}
            className={cn(
              buttonVariants(),
              "group ms-2 me-1 h-9 px-3 text-[13px] font-semibold",
            )}
          >
            <Ripple />
            <Icon
              icon={LoginCircle01Icon}
              size={18}
              flip
              className="[&>path:last-child]:transition-transform [&>path:last-child]:duration-200 group-hover:[&>path:last-child]:translate-x-0.5"
            />
            {t("signIn")}
          </Link>
        }
        member={(user) => (
          <>
            <NotificationsMenu as="popover" className="mx-1" />
            <AccountMenu user={user} />
          </>
        )}
      />
      <Link
        href="/cart"
        aria-label={t("cart")}
        className={buttonVariants({ variant: "icon", className: "ms-1" })}
      >
        <Ripple />
        <Icon icon={ShoppingCart01Icon} size={21} />
      </Link>
    </div>
  );
}

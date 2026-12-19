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
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useSaveLocale } from "~/modules/auth/queries";
import { withReturnTo } from "~/modules/auth/return-to";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";

import { AccountMenu } from "./account-menu";

/** The end side of row 1. The skeleton has the exact size of the bell and the
 * account button, so nothing moves when they arrive. */
export function HeaderActions() {
  const t = useT("shell");
  const pathname = usePathname();
  const saveLocale = useSaveLocale();
  return (
    <div className="ms-auto flex shrink-0 items-center gap-1">
      <LanguageButton as="header" onPick={saveLocale} />
      <ByViewer
        className="flex items-center gap-1"
        guest={
          <Link
            href={withReturnTo("/login", pathname)}
            aria-label={t("signInLabel")}
            className={cn(
              buttonVariants(),
              "group mx-1 h-9 px-3 text-[13px] font-semibold",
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
        loading={
          <>
            <Skeleton className="m-1 size-9 rounded-lg" />
            <Skeleton className="h-9 w-[50px] rounded-lg" />
          </>
        }
        member={(user) => (
          <>
            {/* Opens the notifications popover once it exists (task 2B). */}
            <Link
              href="/account/notifications"
              aria-label={t("notifications")}
              className={buttonVariants({ variant: "icon" })}
            >
              <Ripple />
              <Icon icon={Notification01Icon} />
            </Link>
            <AccountMenu user={user} />
          </>
        )}
      />
      <Link
        href="/cart"
        aria-label={t("cart")}
        className={buttonVariants({ variant: "icon" })}
      >
        <Ripple />
        <Icon icon={ShoppingCart01Icon} size={21} />
      </Link>
    </div>
  );
}

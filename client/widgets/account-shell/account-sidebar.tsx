"use client";

import {
  Logout01Icon,
  PencilEdit02Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";

import { LoadingText } from "~/components/loading-text";
import { LoadingNumber } from "~/components/loading-number";
import {
  ACCOUNT_NAV,
  ACCOUNT_SIDEBAR,
  pageOf,
  type AccountPage,
} from "~/config/nav";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useAccountSummary } from "~/modules/account/queries";
import { Initials } from "~/modules/auth/components/initials";
import { useSignOut } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import { useUnreadCount } from "~/modules/notifications/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Spinner } from "~/ui/spinner";

import { CountBadge } from "./count-badge";

const ITEM =
  "group/item hover:bg-muted hover:text-foreground focus-visible:ring-ring text-badge-text relative flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";

/** The desktop panel sidebar (PRD §12.6, board `Account`): who you are, the
 * black wallet strip, the pages with their badges, and Sign out. `user` is
 * missing until the profile arrives; only their text waits for it. */
export function AccountSidebar({
  user,
  className,
}: {
  user: User | undefined;
  className?: string;
}) {
  const t = useT();
  const current = pageOf(usePathname());
  const summary = useAccountSummary().data;
  const unread = useUnreadCount().data ?? 0;
  const signOut = useSignOut();
  const badges: Partial<Record<AccountPage, number>> = {
    orders: summary ? summary.orders.inProgress + summary.orders.unpaid : 0,
    notifications: unread,
  };

  return (
    <aside
      aria-label={t("shell.accountMenu")}
      className={cn(
        "border-border bg-background below-header-6 sticky overflow-hidden rounded-2xl border",
        className,
      )}
    >
      <div className="flex items-center gap-3 ps-5 pe-4 pt-5 pb-4">
        <Initials
          name={user?.name}
          src={user?.avatarUrl}
          className="size-12 text-base"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold">
            <LoadingText text={user?.name} className="w-24" />
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText text={user?.email} className="w-36" />
          </span>
        </span>
        <Link
          href={ACCOUNT_NAV.profile.href}
          aria-label={t("account.editProfile")}
          className={buttonVariants({
            variant: "icon",
            className: "text-muted-foreground hover:text-foreground size-9",
          })}
        >
          <Ripple />
          <Icon icon={PencilEdit02Icon} size={18} />
        </Link>
      </div>

      <div className="bg-foreground text-background mx-3 mb-3 flex items-center justify-between gap-3 rounded-xl py-3.5 ps-4 pe-3.5">
        <p className="flex flex-col gap-1">
          <span className="text-faint text-xs">{t("account.balance")}</span>
          <strong className="font-price text-lg leading-none font-extrabold">
            <LoadingNumber value={summary?.balance} money onDark />
          </strong>
        </p>
        <Link
          href={ACCOUNT_NAV.wallet.href}
          className="focus-visible:ring-background relative flex h-8 items-center gap-1.5 overflow-hidden rounded-lg bg-white/14 px-3 text-[13px] font-semibold transition-colors duration-200 outline-none hover:bg-white/24 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-current"
        >
          <Ripple />
          <Icon icon={PlusSignIcon} size={16} />
          {t("home.topUp")}
        </Link>
      </div>

      <nav
        aria-label={t("account.pages")}
        className="border-border flex flex-col gap-0.5 border-t p-2"
      >
        {ACCOUNT_SIDEBAR.map((key) => {
          const on = key === current;
          return (
            <Link
              key={key}
              href={ACCOUNT_NAV[key].href}
              aria-current={on ? "page" : undefined}
              className={cn(
                ITEM,
                "aria-[current]:bg-muted aria-[current]:text-foreground aria-[current]:font-semibold",
                // The red mark at the start of the current page.
                "before:bg-brand before:absolute before:-start-2 before:top-2.5 before:bottom-2.5 before:w-[3px] before:scale-y-0 before:rounded-e-[3px] before:transition-transform before:duration-200 aria-[current]:before:scale-y-100",
              )}
            >
              <Ripple />
              <Icon
                icon={ACCOUNT_NAV[key].icon}
                size={20}
                className="text-muted-foreground group-hover/item:text-foreground group-aria-[current]/item:text-foreground shrink-0 transition-colors duration-200"
              />
              <span className="min-w-0 flex-1 truncate">
                {t(`shell.${key}`)}
              </span>
              {key === "wallet" ? (
                <span className="text-muted-foreground text-[13px] font-medium">
                  <LoadingNumber
                    value={summary?.balance}
                    money
                    className="w-14"
                  />
                </span>
              ) : (
                key in badges && <CountBadge count={badges[key] ?? 0} />
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-border border-t p-2">
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
          className={cn(ITEM, "text-link hover:text-link-hover")}
        >
          <Ripple />
          {signOut.isPending ? (
            <Spinner size={20} />
          ) : (
            <Icon icon={Logout01Icon} size={20} flip />
          )}
          {t("shell.signOut")}
        </button>
      </div>
    </aside>
  );
}

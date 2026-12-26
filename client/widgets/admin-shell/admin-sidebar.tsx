"use client";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";

import { LoadingText } from "~/components/loading-text";
import { LogoMark } from "~/components/logo";
import {
  ACCOUNT_NAV,
  ADMIN_GROUPS,
  ADMIN_NAV,
  adminPageOf,
  type AdminPage,
} from "~/config/nav";
import { Link, usePathname } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useAdminSummary } from "~/modules/admin/queries";
import { useMe } from "~/modules/auth/queries";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { CountBadge } from "~/widgets/account-shell/count-badge";
import { VIEW_STORE_ICON } from "~/widgets/seller-shell/store-head";
import { buttonVariants } from "~/ui/button";

import { AutoStrip } from "./auto-process";

const ITEM =
  "group/item hover:bg-muted hover:text-foreground focus-visible:ring-ring text-badge-text relative flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";

/** The nav badges: the waiting queues (PRD §12.8). */
export function useAdminBadges(): Partial<Record<AdminPage, number>> {
  const w = useAdminSummary().data?.waiting;
  return {
    requests: w?.requests.count ?? 0,
    products: w?.products.count ?? 0,
    suggestions: w?.suggestions.count ?? 0,
    moderation: w?.moderation.count ?? 0,
    finance: w?.withdrawals.count ?? 0,
  };
}

/** The desktop admin sidebar (PRD §12.8, board `Admin`): "Admin panel" and
 * the admin's name, the black Auto-process strip, the pages in groups with
 * the queue counts, and the way back to the account. */
export function AdminSidebar({ className }: { className?: string }) {
  const t = useT("admin");
  const current = adminPageOf(usePathname());
  const name = useMe().data?.name;
  const badges = useAdminBadges();

  return (
    <aside
      aria-label={t("menu")}
      className={cn(
        "border-border bg-background below-header-6 sticky overflow-hidden rounded-2xl border",
        className,
      )}
    >
      <div className="flex items-center gap-3 ps-5 pe-4 pt-5 pb-4">
        <LogoMark size={48} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold">
            {t("title")}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            <LoadingText text={name} className="w-24" />
          </span>
        </span>
        <Link
          href="/"
          aria-label={t("openStore")}
          className={buttonVariants({
            variant: "icon",
            className: "text-muted-foreground hover:text-foreground size-9",
          })}
        >
          <Ripple />
          <Icon icon={VIEW_STORE_ICON} size={18} flip />
        </Link>
      </div>

      <AutoStrip />

      <nav aria-label={t("pages")} className="border-border border-t p-2">
        {Object.entries(ADMIN_GROUPS).map(([group, pages]) => (
          <div key={group} className="flex flex-col gap-0.5">
            {group !== "overview" && (
              <span className="text-faint px-3 pt-3.5 pb-1.5 text-xs font-semibold">
                {t(`groups.${group as keyof typeof ADMIN_GROUPS}`)}
              </span>
            )}
            {pages.map((key) => (
              <Link
                key={key}
                href={key === "dashboard" ? "/admin" : ADMIN_NAV[key].href}
                aria-current={key === current ? "page" : undefined}
                className={cn(
                  ITEM,
                  "aria-[current]:bg-muted aria-[current]:text-foreground aria-[current]:font-semibold",
                  "before:bg-brand before:absolute before:-start-2 before:top-2.5 before:bottom-2.5 before:w-[3px] before:scale-y-0 before:rounded-e-[3px] before:transition-transform before:duration-200 aria-[current]:before:scale-y-100",
                )}
              >
                <Ripple />
                <Icon
                  icon={ADMIN_NAV[key].icon}
                  size={20}
                  className="text-muted-foreground group-hover/item:text-foreground group-aria-[current]/item:text-foreground shrink-0 transition-colors duration-200"
                />
                <span className="min-w-0 flex-1 truncate">
                  {t(`nav.${key}`)}
                </span>
                {key in badges && <CountBadge count={badges[key] ?? 0} />}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-border border-t p-2">
        <Link href={ACCOUNT_NAV.overview.href} className={ITEM}>
          <Ripple />
          <Icon
            icon={ArrowLeft01Icon}
            size={20}
            flip
            className="text-muted-foreground shrink-0"
          />
          {t("backToAccount")}
        </Link>
      </div>
    </aside>
  );
}

"use client";

import {
  ArrowRight01Icon,
  Store01Icon,
  UserShield01Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import { LanguageButton } from "~/components/language-button";
import { ACCOUNT_GROUPS, ACCOUNT_NAV, type AccountPage } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { useAccountSummary } from "~/modules/account/queries";
import { Initials } from "~/modules/auth/components/initials";
import { useSaveLocale, useSignOut } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import { useUnreadCount } from "~/modules/notifications/queries";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Spinner } from "~/ui/spinner";
import { CountBadge } from "~/widgets/account-shell/count-badge";
import { OrderTiles, WalletCard } from "~/widgets/account-shell/summary-cards";
import { NotificationsMenu } from "~/widgets/site-header/notifications-menu";

export const GROUP_TITLE =
  "text-muted-foreground px-8 pt-[22px] pb-[7px] font-sans text-[13px] font-medium";
/** A white settings card; its rows are split by full-width hairlines. */
export const GROUP =
  "bg-background md:border-border divide-border mx-4 divide-y overflow-hidden rounded-[14px] md:border";
const ROW =
  "bg-background hover:bg-muted focus-visible:ring-ring relative flex min-h-[50px] w-full items-center gap-3 px-3.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset";
const CHEVRON = (
  <Icon
    icon={ArrowRight01Icon}
    size={18}
    flip
    className="text-faint shrink-0"
  />
);

/** The phone app bar of the account home: the title and, signed in, the bell. */
export function AccountTopBar({ bell = false }: { bell?: boolean }) {
  const t = useT("shell");
  return (
    <div className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:static md:z-auto md:border-0">
      <div className="flex h-14 items-center gap-1 ps-4 pe-2">
        <h1 className="min-w-0 flex-1 text-xl font-bold">{t("account")}</h1>
        {bell && <NotificationsMenu as="sheet" />}
      </div>
    </div>
  );
}

function Row({
  href,
  icon,
  label,
  end,
}: {
  href: string;
  icon: IconSvgElement;
  label: string;
  end?: ReactNode;
}) {
  return (
    <Link href={href} className={ROW}>
      <Ripple />
      <span className="bg-foreground text-background grid size-[30px] shrink-0 place-items-center rounded-md">
        <Icon icon={icon} size={18} />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {end}
      {CHEVRON}
    </Link>
  );
}

/**
 * The phone account home (PRD §12.6, board `MobileAccount`), iPhone-Settings
 * style: who you are, the black wallet card, the order tiles, the pages in
 * groups, and Sign out. Nothing here waits for the profile but its text.
 */
export function AccountHome({ user }: { user: User | undefined }) {
  const t = useT();
  const summary = useAccountSummary().data;
  const unread = useUnreadCount().data ?? 0;
  const saveLocale = useSaveLocale();
  const signOut = useSignOut();
  const badges: Partial<Record<AccountPage, number>> = {
    orders: summary ? summary.orders.inProgress + summary.orders.unpaid : 0,
    notifications: unread,
  };

  return (
    <div data-grouped className="flex flex-1 flex-col">
      <AccountTopBar bell />
      <Link
        href={ACCOUNT_NAV.profile.href}
        className="bg-background hover:bg-muted focus-visible:ring-ring relative mx-4 mt-3 flex items-center gap-3.5 overflow-hidden rounded-2xl p-3.5 transition-colors duration-200 outline-none focus-visible:ring-2"
      >
        <Ripple />
        <Initials
          name={user?.name}
          src={user?.avatarUrl}
          className="size-[52px] text-[17px]"
        />
        <span
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-0.5 transition-opacity duration-300",
            !user && "opacity-0",
          )}
        >
          <span className="font-display truncate text-[17px] font-bold">
            {user?.name ?? "\u00a0"}
          </span>
          <span className="text-muted-foreground truncate text-[13px]">
            {user?.email ?? "\u00a0"}
          </span>
        </span>
        {CHEVRON}
      </Link>

      <WalletCard className="mx-4 mt-3" />
      <OrderTiles className="mx-4 mt-3" />

      {Object.entries(ACCOUNT_GROUPS).map(([group, pages]) => (
        <section key={group}>
          <h2 className={GROUP_TITLE}>
            {t(`account.groups.${group as keyof typeof ACCOUNT_GROUPS}`)}
          </h2>
          <div className={GROUP}>
            {pages.map((key) => (
              <Row
                key={key}
                href={ACCOUNT_NAV[key].href}
                icon={ACCOUNT_NAV[key].icon}
                label={t(`shell.${key}`)}
                end={
                  key in badges && (
                    <CountBadge
                      count={badges[key] ?? 0}
                      className="h-[22px] min-w-[22px] px-[7px] text-xs"
                    />
                  )
                }
              />
            ))}
            {group === "account" && (
              <LanguageButton as="row" onPick={saveLocale} />
            )}
          </div>
        </section>
      ))}

      {/* Known only once the profile is here, so it opens. */}
      <Collapse show={!!(user?.storeId || user?.role === "admin")}>
        <h2 className={GROUP_TITLE}>{t("shell.otherPanels")}</h2>
        <div className={GROUP}>
          {user?.storeId && (
            <Row
              href="/seller"
              icon={Store01Icon}
              label={t("shell.sellerPanel")}
            />
          )}
          {user?.role === "admin" && (
            <Row
              href="/admin"
              icon={UserShield01Icon}
              label={t("shell.adminPanel")}
            />
          )}
        </div>
      </Collapse>

      <div className={cn(GROUP, "mt-6")}>
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
          className={cn(ROW, "text-link relative justify-center font-semibold")}
        >
          <Ripple />
          {t("shell.signOut")}
          {/* Beside the centred word, so it never moves. */}
          {signOut.isPending && (
            <Spinner size={16} className="absolute end-4" />
          )}
        </button>
      </div>
    </div>
  );
}

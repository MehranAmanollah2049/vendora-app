"use client";

import {
  ArrowRight01Icon,
  CancelCircleIcon,
  CreditCardIcon,
  PackageDeliveredIcon,
  PackageIcon,
  PlusSignIcon,
  Store01Icon,
  UserShield01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { Collapse } from "~/components/collapse";
import { LanguageButton } from "~/components/language-button";
import { LogoMark } from "~/components/logo";
import { ACCOUNT_GROUPS, ACCOUNT_NAV, type AccountPage } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  useAccountSummary,
  type AccountSummary,
} from "~/modules/account/queries";
import { Initials } from "~/modules/auth/components/initials";
import { useSaveLocale, useSignOut } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import { useUnreadCount } from "~/modules/notifications/queries";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { CountBadge } from "~/widgets/account-shell/count-badge";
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

const TILES = [
  { key: "inProgress", tab: "active", icon: PackageIcon, tone: "bg-brand" },
  { key: "unpaid", tab: "unpaid", icon: CreditCardIcon, tone: "bg-brand" },
  {
    key: "delivered",
    tab: "delivered",
    icon: PackageDeliveredIcon,
    tone: "bg-foreground",
  },
  {
    key: "cancelled",
    tab: "cancelled",
    icon: CancelCircleIcon,
    tone: "bg-foreground",
  },
] as const satisfies readonly {
  key: keyof AccountSummary["orders"];
  tab: string;
  icon: IconSvgElement;
  tone: string;
}[];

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
        <Initials name={user?.name} className="size-[52px] text-[17px]" />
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

      <section
        aria-label={t("home.wallet")}
        className="bg-foreground text-background mx-4 mt-3 flex flex-col gap-5 rounded-2xl p-[18px]"
      >
        <div className="text-faint flex items-center justify-between gap-3 text-sm font-medium">
          <span className="flex items-center gap-2">
            <Icon icon={Wallet01Icon} size={18} />
            {t("home.wallet")}
          </span>
          <LogoMark size={28} />
        </div>
        <p className="flex flex-col gap-2">
          <strong className="font-price text-[30px] leading-none font-extrabold ltr:tracking-[-0.02em]">
            <AnimatedNumber value={summary?.balance ?? 0} money />
          </strong>
          <span className="text-faint text-[13px]">{t("account.refunds")}</span>
        </p>
        <div className="flex items-center justify-between gap-3">
          <Link
            href={ACCOUNT_NAV.wallet.href}
            className="bg-background text-foreground hover:bg-muted focus-visible:ring-background focus-visible:ring-offset-foreground relative flex h-10 items-center gap-1.5 overflow-hidden rounded-[10px] px-4 text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <Ripple />
            <Icon icon={PlusSignIcon} size={16} />
            {t("home.topUp")}
          </Link>
          <Link
            href={ACCOUNT_NAV.wallet.href}
            className="group/link focus-visible:ring-background relative flex h-10 items-center gap-0.5 rounded-lg px-1 text-[13px] font-medium outline-none focus-visible:ring-2"
          >
            {t("account.transactions")}
            <Icon
              icon={ArrowRight01Icon}
              size={16}
              flip
              className="transition-transform duration-200 group-hover/link:translate-x-0.5 rtl:group-hover/link:-translate-x-0.5"
            />
          </Link>
        </div>
      </section>

      <nav
        aria-label={t("account.tilesLabel")}
        className="bg-background mx-4 mt-3 grid grid-cols-4 overflow-hidden rounded-2xl"
      >
        {TILES.map(({ key, tab, icon, tone }, i) => (
          <Link
            key={key}
            href={`${ACCOUNT_NAV.orders.href}?tab=${tab}`}
            className={cn(
              "hover:bg-muted focus-visible:ring-ring relative flex flex-col items-center justify-center gap-1.5 px-1 pt-3.5 pb-3 text-xs font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset",
              i > 0 &&
                "after:bg-border after:absolute after:start-0 after:top-[22%] after:bottom-[22%] after:w-px",
            )}
          >
            <Ripple />
            <span className="bg-muted relative grid size-10 place-items-center rounded-xl">
              <Icon icon={icon} size={20} />
              <CountBadge
                count={summary?.orders[key] ?? 0}
                className={cn(
                  "ring-background absolute -end-[7px] -top-[5px] ring-2",
                  tone,
                )}
              />
            </span>
            {t(`account.tiles.${key}`)}
          </Link>
        ))}
      </nav>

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
          className={cn(ROW, "text-link justify-center font-semibold")}
        >
          <Ripple />
          {t("shell.signOut")}
        </button>
      </div>
    </div>
  );
}

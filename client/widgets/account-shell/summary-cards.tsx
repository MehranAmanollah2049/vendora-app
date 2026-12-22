"use client";

import {
  ArrowRight01Icon,
  CancelCircleIcon,
  CreditCardIcon,
  PackageDeliveredIcon,
  PackageIcon,
  PlusSignIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";

import { AnimatedNumber } from "~/components/animated-number";
import { LogoMark } from "~/components/logo";
import { ACCOUNT_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import {
  useAccountSummary,
  type AccountSummary,
} from "~/modules/account/queries";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import { CountBadge } from "./count-badge";

/** The black wallet card of the account home and the dashboard (PRD §12.6):
 * the balance, "Top up" and the transactions. Larger on desktop. */
export function WalletCard({ className }: { className?: string }) {
  const t = useT();
  const summary = useAccountSummary().data;
  return (
    <section
      aria-label={t("home.wallet")}
      className={cn(
        "bg-foreground text-background flex flex-col justify-between gap-5 rounded-2xl p-[18px] md:px-[22px] md:pt-[22px] md:pb-5",
        className,
      )}
    >
      <div className="text-faint flex items-center justify-between gap-3 text-sm font-medium">
        <span className="flex items-center gap-2">
          <Icon icon={Wallet01Icon} size={18} />
          {t("home.wallet")}
        </span>
        <LogoMark size={28} />
      </div>
      <p className="flex flex-col gap-2">
        <strong className="font-price text-[30px] leading-none font-extrabold md:text-[34px] ltr:tracking-[-0.02em]">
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
          className="group/link focus-visible:ring-background relative flex h-10 items-center gap-0.5 rounded-lg px-1 text-[13px] font-medium outline-none focus-visible:ring-2 md:text-sm"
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

/** The 4 order tiles with their counts, each opening its Orders tab. */
export function OrderTiles({ className }: { className?: string }) {
  const t = useT("account");
  const summary = useAccountSummary().data;
  return (
    <nav
      aria-label={t("tilesLabel")}
      className={cn("grid grid-cols-4 overflow-hidden", className)}
    >
      {TILES.map(({ key, tab, icon, tone }, i) => (
        <Link
          key={key}
          href={`${ACCOUNT_NAV.orders.href}?tab=${tab}`}
          className={cn(
            "hover:bg-muted focus-visible:ring-ring relative flex flex-col items-center justify-center gap-1.5 px-1 pt-3.5 pb-3 text-xs font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:gap-2 md:px-2 md:py-[18px] md:text-sm",
            i > 0 &&
              "after:bg-border after:absolute after:start-0 after:top-[22%] after:bottom-[22%] after:w-px",
          )}
        >
          <Ripple />
          <span className="bg-muted relative grid size-10 place-items-center rounded-xl md:size-12 md:rounded-[14px]">
            <Icon icon={icon} size={20} />
            <CountBadge
              count={summary?.orders[key] ?? 0}
              className={cn(
                "ring-background absolute -end-[7px] -top-[5px] ring-2",
                tone,
              )}
            />
          </span>
          {t(`tiles.${key}`)}
        </Link>
      ))}
    </nav>
  );
}

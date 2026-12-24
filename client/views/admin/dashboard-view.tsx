"use client";

import {
  Analytics01Icon,
  BankIcon,
  ChartHistogramIcon,
  Coins01Icon,
  DeliveryTruck01Icon,
  DiscountTag01Icon,
  PackageIcon,
  Store01Icon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsNumberLiteral, useQueryState } from "nuqs";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { BusyMark } from "~/components/busy-mark";
import { EmptyState } from "~/components/empty-state";
import { LoadingNumber } from "~/components/loading-number";
import { LoadingText } from "~/components/loading-text";
import { MoreLink } from "~/components/more-link";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatWhen } from "~/lib/dates";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import {
  useAdminDashboard,
  useAdminSummary,
  useSweep,
} from "~/modules/admin/queries";
import {
  QUEUES,
  type AdminDashboard,
  type QueueKey,
} from "~/modules/admin/types";
import { DASHBOARD_DAYS, type DashboardDays } from "~/modules/seller/types";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { useWaitingCount } from "~/widgets/admin-shell/auto-process";
import { SalesChart } from "~/widgets/seller-dashboard/sales-chart";

import { AutoTimer, useAutoOn } from "./admin-parts";

/** A white panel on desktop; on phones a section under an 8px grey band. */
export const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
export const HEAD =
  "md:border-border flex items-center justify-between gap-3 px-4 pt-4 pb-3 md:min-h-[60px] md:border-b md:px-5 md:py-0";
export const TITLE = "flex items-center gap-2 text-[17px] font-bold";
const ROW = "flex w-full items-center gap-3 px-4 py-3 md:px-5";

const PERCENT = {
  style: "percent",
  signDisplay: "exceptZero",
  maximumFractionDigits: 0,
} as const;

export const daysParser = parseAsNumberLiteral(DASHBOARD_DAYS).withDefault(30);

/** Each queue's card: where it opens and its icon. */
const QUEUE_CARDS: Record<QueueKey, { href: string; icon: IconSvgElement }> = {
  requests: ADMIN_NAV.requests,
  products: ADMIN_NAV.products,
  suggestions: ADMIN_NAV.suggestions,
  moderation: ADMIN_NAV.moderation,
  withdrawals: { href: ADMIN_NAV.finance.href, icon: BankIcon },
};

/**
 * The admin dashboard (PRD §12.8, boards `AdminDashboard`,
 * `MobileAdminDashboard` and their `…Empty`): the 7 / 30 days switch,
 * "Waiting for you" with a card per queue, 5 KPI cards, the GMV chart,
 * platform revenue and the top stores. A fresh install reads "No sales yet".
 */
export function AdminDashboardView() {
  const t = useT("admin.dashboard");
  const [days, setDays] = useQueryState("days", daysParser);
  const { data, isPlaceholderData } = useAdminDashboard(days);
  const waiting = useWaitingCount();
  useSweep();

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={
        <div className="flex flex-col gap-3 px-4 pt-[18px] pb-3.5 md:flex-row md:items-center md:justify-between md:gap-4 md:p-0">
          <div className="flex min-h-11 min-w-0 flex-col justify-center">
            <h1 className="truncate text-[22px] font-bold md:text-[26px]">
              {t("title")}
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              <LoadingText
                text={
                  waiting === undefined
                    ? undefined
                    : waiting
                      ? t("waitingCount", { count: waiting })
                      : t("noneWaiting")
                }
                className="w-48"
              />
            </p>
          </div>
          <PeriodSwitch days={days} onChange={(v) => void setDays(v)} />
        </div>
      }
    >
      <div className="flex flex-col md:mt-5 md:gap-5">
        <Waiting />
        <Kpis data={data} />

        <section aria-label={t("chart")} className={PANEL}>
          <div className={HEAD}>
            <div className="flex flex-col gap-[3px] md:py-4">
              <h2 className={TITLE}>
                {t("chart")}
                <BusyMark on={isPlaceholderData} />
              </h2>
              <span className="text-muted-foreground text-[13px]">
                <span className="max-md:hidden">{t("chartHint")}</span>
                <span className="md:hidden">{t("chartHintTap")}</span>
              </span>
            </div>
          </div>
          <div className="px-4 pb-5 md:px-5 md:pt-4">
            <Swap id={data ? "ready" : "loading"}>
              <SalesChart chart={data?.chart} emptyText={t("chartEmpty")} />
            </Swap>
          </div>
        </section>

        <div className="grid items-stretch md:grid-cols-2 md:gap-5">
          <Revenue data={data} />
          <TopStores rows={data?.topStores} />
        </div>
      </div>
    </PanelPage>
  );
}

/** "Waiting for you": a card per queue, each opening its page. */
function Waiting() {
  const t = useT("admin.dashboard");
  const tn = useT("admin");
  const locale = useLocale() as Locale;
  const waiting = useAdminSummary().data?.waiting;
  const on = useAutoOn();
  return (
    <section
      aria-label={t("waiting")}
      className={cn(PANEL, "overflow-hidden max-md:border-t-0")}
    >
      <div className={HEAD}>
        <div className="flex flex-col gap-[3px] md:py-4">
          <h2 className={TITLE}>{t("waiting")}</h2>
          <span className="text-muted-foreground text-[13px]">
            {t("waitingText")}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5">
        {QUEUES.map((key) => {
          const q = waiting?.[key];
          const busy = !!q?.count;
          return (
            <Link
              key={key}
              href={QUEUE_CARDS[key].href}
              className="group/q hover:bg-muted/60 focus-visible:ring-ring border-muted relative flex min-w-0 items-center gap-3 overflow-hidden border-t px-4 py-4 transition-colors duration-200 outline-none last:col-span-full focus-visible:ring-2 focus-visible:ring-inset max-md:odd:border-e md:border-t-0 md:ps-5 md:last:col-span-1 md:[&+&]:border-s"
            >
              <Ripple />
              <span
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-xl transition-colors duration-300",
                  busy
                    ? "bg-foreground text-background"
                    : "bg-muted text-faint",
                )}
              >
                <Icon icon={QUEUE_CARDS[key].icon} size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <small className="text-muted-foreground truncate text-[13px]">
                  {key === "withdrawals" ? t("withdrawals") : tn(`nav.${key}`)}
                </small>
                <b className="text-[22px] leading-tight font-extrabold">
                  <LoadingNumber value={q?.count} />
                </b>
                <span
                  className={cn(
                    "truncate text-xs",
                    busy ? "text-wait-text" : "text-ok",
                  )}
                >
                  {q?.count && on && q.next ? (
                    <AutoTimer at={q.next} label="nextIn" className="inline" />
                  ) : (
                    <LoadingText
                      text={
                        q &&
                        (q.count && q.oldest
                          ? t("oldest", { at: formatWhen(q.oldest, locale) })
                          : t("allDone"))
                      }
                      className="w-20"
                    />
                  )}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Kpis({ data }: { data: AdminDashboard | undefined }) {
  const t = useT("admin.dashboard");
  const locale = useLocale() as Locale;
  const k = data?.kpis;
  const change =
    k && data.days === 30 && k.gmv > 0 && k.previousGmv > 0
      ? (k.gmv - k.previousGmv) / k.previousGmv
      : null;
  const lastDays = data && t("lastDays", { count: data.days });
  const cards: Kpi[] = [
    {
      key: "gmv",
      icon: ChartHistogramIcon,
      value: <LoadingNumber value={k?.gmv} money />,
      sub: !k
        ? undefined
        : k.gmv === 0
          ? t("noSales")
          : change !== null
            ? t.rich("change", {
                n: () => <AnimatedNumber value={change} options={PERCENT} />,
              })
            : lastDays,
      up: change !== null && change >= 0,
    },
    {
      key: "revenue",
      icon: Coins01Icon,
      value: <LoadingNumber value={k?.revenue} money />,
      sub: t("allIncome"),
    },
    {
      key: "commissions",
      icon: Analytics01Icon,
      value: <LoadingNumber value={k?.commissions} money />,
      sub:
        data &&
        t("ofStoreSales", {
          rate: formatNumber(data.commissionRate, locale, { style: "percent" }),
        }),
    },
    {
      key: "orders",
      icon: PackageIcon,
      value: <LoadingNumber value={k?.orders} />,
      sub: lastDays,
    },
    {
      key: "newUsers",
      icon: UserMultipleIcon,
      value: <LoadingNumber value={k?.newUsers} />,
      sub: !k
        ? undefined
        : k.newUsers === 0
          ? t("noSignups")
          : t("newSellers", { count: k.newSellers }),
    },
  ];
  return <KpiGrid cards={cards} label={(key) => t(`kpis.${key}`)} />;
}

/** 7 days · 30 days (30 the default, so it leaves the URL). */
export function PeriodSwitch({
  days,
  onChange,
}: {
  days: DashboardDays;
  onChange: (days: DashboardDays | null) => void;
}) {
  const t = useT("admin.dashboard");
  return (
    <div
      role="group"
      aria-label={t("period")}
      className="bg-muted grid shrink-0 grid-cols-2 gap-0.5 rounded-[10px] p-[3px] md:inline-grid"
    >
      {DASHBOARD_DAYS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={days === value}
          onClick={() => onChange(value === 30 ? null : value)}
          className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:font-semibold aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)] md:h-8"
        >
          {t("days", { count: value })}
        </button>
      ))}
    </div>
  );
}

export type Kpi = {
  key: string;
  icon: IconSvgElement;
  value: ReactNode;
  /** `undefined` while loading. */
  sub: ReactNode;
  up?: boolean;
};

/** The 5 KPI cards of the dashboard and Finance (2 a row on phones, the
 * last full width). */
export function KpiGrid({
  cards,
  label,
}: {
  cards: Kpi[];
  label: (key: string) => string;
}) {
  return (
    <div className="max-md:border-muted grid grid-cols-2 gap-3 px-4 pt-4 pb-4 max-md:border-t-8 md:grid-cols-5 md:gap-4 md:p-0">
      {cards.map((c) => (
        <div
          key={c.key}
          className="border-border bg-background flex min-w-0 flex-col gap-1.5 rounded-2xl border p-3.5 last:col-span-full md:px-[18px] md:py-4 md:last:col-span-1"
        >
          <span className="text-muted-foreground flex items-center gap-1.5 text-[13px] font-medium">
            <Icon icon={c.icon} size={16} className="text-faint shrink-0" />
            <span className="truncate">{label(c.key)}</span>
          </span>
          <strong className="text-[19px] leading-tight font-extrabold whitespace-nowrap md:text-[22px]">
            {c.value}
          </strong>
          <span
            className={cn(
              "text-xs md:truncate",
              c.up ? "text-ok font-semibold" : "text-faint",
            )}
          >
            {c.sub ?? <LoadingText text={undefined} className="w-24" />}
          </span>
        </div>
      ))}
    </div>
  );
}

const REVENUE_ROWS = [
  { key: "commissions", icon: Analytics01Icon },
  { key: "vendoraSales", icon: Store01Icon },
  { key: "shipping", icon: DeliveryTruck01Icon },
  { key: "platformDiscounts", icon: DiscountTag01Icon },
] as const;

/** Platform revenue (PRD §4.25): what makes it up, then the total. */
function Revenue({ data }: { data: AdminDashboard | undefined }) {
  const t = useT("admin.dashboard");
  const locale = useLocale() as Locale;
  return (
    <section
      aria-label={t("revenue.title")}
      className={cn(PANEL, "flex flex-col overflow-hidden")}
    >
      <div className={HEAD}>
        <h2 className={TITLE}>{t("revenue.title")}</h2>
        <MoreLink href={ADMIN_NAV.finance.href}>{t("finance")}</MoreLink>
      </div>
      <ul className="divide-muted flex flex-1 flex-col divide-y">
        {REVENUE_ROWS.map(({ key, icon }) => {
          const value = data?.revenue[key];
          const minus = key === "platformDiscounts" && !!value;
          return (
            <li key={key} className={cn(ROW, "min-h-[65px]")}>
              <span className="bg-muted grid size-10 shrink-0 place-items-center rounded-[10px]">
                <Icon icon={icon} size={18} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="truncate text-sm font-semibold">
                  {t(`revenue.${key}`)}
                </b>
                <small className="text-faint truncate text-xs">
                  {key === "commissions"
                    ? data &&
                      t("revenue.commissionsText", {
                        rate: formatNumber(data.commissionRate, locale, {
                          style: "percent",
                        }),
                      })
                    : t(`revenue.${key}Text`)}
                </small>
              </span>
              <b
                className={cn(
                  "font-price shrink-0 text-sm font-bold",
                  minus && "text-brand",
                )}
              >
                {minus && "−"}
                <LoadingNumber value={value} money />
              </b>
            </li>
          );
        })}
      </ul>
      <div className="bg-muted/50 flex min-h-14 items-center justify-between px-4 text-[15px] font-bold md:px-5">
        <span>{t("revenue.total")}</span>
        <strong className="font-price text-lg font-extrabold">
          <LoadingNumber value={data?.kpis.revenue} money />
        </strong>
      </div>
    </section>
  );
}

/** The 5 stores that sold most, a bar each against the first; Finance
 * shows them by commission (`commissions`). */
export function TopStores({
  rows,
  commissions = false,
}: {
  rows: AdminDashboard["topStores"] | undefined;
  commissions?: boolean;
}) {
  const t = useT("admin.dashboard");
  const tf = useT("admin.finance");
  const by = (s: AdminDashboard["topStores"][number]) =>
    commissions ? s.commission : s.sales;
  const sorted = commissions
    ? rows?.toSorted((x, y) => y.commission - x.commission)
    : rows;
  const best = (sorted?.[0] && by(sorted[0])) || 1;
  const state = !rows ? "loading" : rows.length ? "ready" : "empty";
  return (
    <section
      aria-label={commissions ? tf("byStore") : t("topStores")}
      className={cn(PANEL, "flex flex-col")}
    >
      <div className={HEAD}>
        <h2 className={TITLE}>
          {commissions ? tf("byStore") : t("topStores")}
        </h2>
        {!commissions && (
          <MoreLink href={ADMIN_NAV.stores.href}>{t("allStores")}</MoreLink>
        )}
      </div>
      <Swap id={state}>
        {state === "loading" && (
          <div className="flex flex-col">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className={cn(ROW, "min-h-[65px]")}>
                <Skeleton className="size-10 rounded-[11px]" />
                <span className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-2/5" />
                  <Skeleton className="h-1.5 w-full" />
                </span>
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        )}
        {state === "empty" && (
          <EmptyState
            size="sm"
            icon={Store01Icon}
            title={commissions ? tf("noCommissions") : t("noTop")}
            description={commissions ? tf("noCommissionsText") : t("noTopText")}
          />
        )}
        {state === "ready" && (
          <ul className="divide-muted flex flex-col divide-y">
            {sorted!.map((s) => (
              <li key={s.id} className={cn(ROW, "min-h-[65px]")}>
                <StoreLogo store={s} size={40} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <b className="truncate text-sm font-semibold">{s.name}</b>
                  <span className="bg-muted block h-1.5 overflow-hidden rounded-full">
                    <i
                      className="bg-foreground block h-full rounded-full transition-[width] duration-500"
                      style={{ width: `${(by(s) / best) * 100}%` }}
                    />
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <b className="font-price text-sm font-bold">
                    <AnimatedNumber value={by(s)} money />
                  </b>
                  <small className="text-faint text-xs">
                    {commissions
                      ? tf.rich("ofSales", {
                          n: () => <AnimatedNumber value={s.sales} money />,
                        })
                      : t.rich("commission", {
                          n: () => (
                            <AnimatedNumber value={s.commission} money />
                          ),
                        })}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Swap>
    </section>
  );
}

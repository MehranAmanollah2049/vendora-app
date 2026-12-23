"use client";

import {
  Analytics01Icon,
  Clock01Icon,
  Coins01Icon,
  DeliveryTruck01Icon,
  PackageIcon,
  StarIcon,
  Store01Icon,
  Tick02Icon,
  ArrowRight01Icon,
  PackageOpenIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import { parseAsNumberLiteral, useQueryState } from "nuqs";
import type { ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { BusyMark } from "~/components/busy-mark";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { LoadingNumber } from "~/components/loading-number";
import { LoadingText } from "~/components/loading-text";
import { MoreLink } from "~/components/more-link";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { SELLER_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMonthYear } from "~/lib/dates";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { SHIP_TONE } from "~/modules/orders/components/order-card";
import { COMMISSION } from "~/modules/requests/queries";
import { useSellerDashboard, useSellerSummary } from "~/modules/seller/queries";
import { DASHBOARD_DAYS, type SellerDashboard } from "~/modules/seller/types";
import { buttonVariants } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { SalesChart } from "~/widgets/seller-dashboard/sales-chart";

/** A white panel on desktop; on phones a section under an 8px grey band. */
const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
const HEAD =
  "md:border-border flex items-center justify-between gap-3 px-4 pt-4 pb-3 md:min-h-[60px] md:border-b md:px-5 md:py-0";
const TITLE = "flex items-center gap-2 text-[17px] font-bold";
const ROW = "flex w-full items-center gap-3 px-4 py-3 md:px-5";
const TILE =
  "border-muted relative size-12 shrink-0 overflow-hidden rounded-[10px] border";

const PERCENT = {
  style: "percent",
  signDisplay: "exceptZero",
  maximumFractionDigits: 0,
} as const;
const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

const daysParser = parseAsNumberLiteral(DASHBOARD_DAYS).withDefault(30);

/**
 * The seller dashboard (PRD §12.7, boards `SellerDashboard`,
 * `MobileSellerDashboard` and their `…Empty`): the store's name, the 7 / 30
 * days switch, "Get your store ready" for a new store, 5 KPI cards, the sales
 * chart, low stock and the latest shipments. A new store reads honest zeros.
 */
export function SellerDashboardView() {
  const t = useT("seller.dashboard");
  const locale = useLocale() as Locale;
  const [days, setDays] = useQueryState("days", daysParser);
  const store = useSellerSummary().data?.store;
  const { data, isPlaceholderData } = useSellerDashboard(days);

  return (
    <PanelPage
      title={t("title")}
      back="/seller"
      heading={
        <div className="flex flex-col gap-3 px-4 pt-[18px] pb-3.5 md:flex-row md:items-center md:justify-between md:gap-4 md:p-0">
          <div className="flex min-h-11 min-w-0 flex-col justify-center">
            <h1 className="truncate text-[22px] font-bold md:text-[26px]">
              <LoadingText text={store?.name} className="w-40" />
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              <LoadingText
                text={
                  store &&
                  t("since", { date: formatMonthYear(store.createdAt, locale) })
                }
                className="w-56"
              />
            </p>
          </div>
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
                onClick={() => void setDays(value === 30 ? null : value)}
                className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:font-semibold aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)] md:h-8"
              >
                {t("days", { count: value })}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <div className="flex flex-col md:mt-5 md:gap-5">
        <Collapse show={!!data?.checklist}>
          <Checklist checklist={data?.checklist ?? null} />
        </Collapse>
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
              <SalesChart chart={data?.chart} />
            </Swap>
          </div>
        </section>

        <div className="grid items-stretch md:grid-cols-2 md:gap-5">
          <LowStock rows={data?.lowStock} />
          <Latest rows={data?.latest} />
        </div>
      </div>
    </PanelPage>
  );
}

function Kpis({ data }: { data: SellerDashboard | undefined }) {
  const t = useT("seller.dashboard");
  const locale = useLocale() as Locale;
  const k = data?.kpis;
  const change =
    k && data.days === 30 && k.sales > 0 && k.previousSales > 0
      ? (k.sales - k.previousSales) / k.previousSales
      : null;
  const lastDays = data && t("lastDays", { count: data.days });
  const cards: {
    key: string;
    icon: IconSvgElement;
    value: ReactNode;
    sub: ReactNode;
    up?: boolean;
  }[] = [
    {
      key: "sales",
      icon: Analytics01Icon,
      value: <LoadingNumber value={k?.sales} money />,
      sub: !k
        ? undefined
        : k.sales === 0
          ? t("noSales")
          : change !== null
            ? t.rich("change", {
                n: () => <AnimatedNumber value={change} options={PERCENT} />,
              })
            : lastDays,
      up: change !== null && change >= 0,
    },
    {
      key: "net",
      icon: Coins01Icon,
      value: <LoadingNumber value={k?.net} money />,
      sub: t("afterCommission", {
        rate: formatNumber(COMMISSION, locale, { style: "percent" }),
      }),
    },
    {
      key: "pending",
      icon: Clock01Icon,
      value: <LoadingNumber value={k?.pending} money />,
      sub: k && t("onTheWay", { count: k.activeShipments }),
    },
    {
      key: "orders",
      icon: PackageIcon,
      value: <LoadingNumber value={k?.orders} />,
      sub: lastDays,
    },
    {
      key: "rating",
      icon: StarIcon,
      value: !k ? (
        <LoadingNumber value={undefined} />
      ) : k.rating.count === 0 ? (
        "–"
      ) : (
        <>
          ★ <AnimatedNumber value={k.rating.avg} options={ONE_DECIMAL} />
        </>
      ),
      sub: !k
        ? undefined
        : k.rating.count === 0
          ? t("noRatings")
          : t("ratings", { count: k.rating.count }),
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 px-4 pt-1 pb-4 md:grid-cols-5 md:gap-4 md:p-0">
      {cards.map((c) => (
        <div
          key={c.key}
          className="border-border bg-background flex min-w-0 flex-col gap-1.5 rounded-2xl border p-3.5 last:col-span-full md:px-[18px] md:py-4 md:last:col-span-1"
        >
          <span className="text-muted-foreground flex items-center gap-1.5 text-[13px] font-medium">
            <Icon icon={c.icon} size={16} className="text-faint shrink-0" />
            <span className="truncate">{t(`kpis.${c.key}`)}</span>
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

const STEPS = [
  { key: "sell", href: SELLER_NAV.sell.href },
  { key: "store", href: SELLER_NAV.store.href },
  { key: "code", href: SELLER_NAV.codes.href },
] as const;

/** "Get your store ready": three steps, the first one black. */
function Checklist({ checklist }: { checklist: SellerDashboard["checklist"] }) {
  const t = useT("seller.dashboard.ready");
  const locale = useLocale() as Locale;
  const done = {
    sell: false,
    store: !!checklist?.storePage,
    code: !!checklist?.code,
  };
  return (
    <section
      aria-label={t("title")}
      className={cn(PANEL, "p-4 max-md:border-t-0 md:p-5")}
    >
      <div className="flex items-center gap-3.5">
        <span className="bg-foreground text-background grid size-12 shrink-0 place-items-center rounded-[14px]">
          <Icon icon={Store01Icon} size={26} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold">{t("title")}</h2>
          <p className="text-muted-foreground mt-0.5 text-sm">{t("text")}</p>
        </div>
      </div>
      <ol className="mt-[18px] flex flex-col">
        {STEPS.map(({ key, href }, i) => (
          <li
            key={key}
            className="border-muted flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t py-3.5 md:flex-nowrap"
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold transition-colors duration-300",
                done[key] ? "bg-brand-soft text-brand" : "bg-muted",
              )}
            >
              {done[key] ? (
                <Icon icon={Tick02Icon} size={15} />
              ) : (
                formatNumber(i + 1, locale)
              )}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="text-sm font-semibold">{t(`${key}.title`)}</b>
              <small className="text-muted-foreground text-[13px]">
                {t(`${key}.text`)}
              </small>
            </span>
            <Link
              href={href}
              className={buttonVariants({
                variant: i === 0 ? "primary" : "secondary",
                size: "sm",
                className: "max-md:ms-[42px] max-md:h-10 max-md:flex-1",
              })}
            >
              {t(`${key}.action`)}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Skeleton rows while loading, then the rows or the empty state. */
function Rows<T>({
  rows,
  empty,
  children,
}: {
  rows: T[] | undefined;
  empty: ReactNode;
  children: (row: T) => ReactNode;
}) {
  const state = !rows ? "loading" : rows.length ? "ready" : "empty";
  return (
    <Swap id={state}>
      {state === "loading" && (
        <div className="flex flex-col">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={ROW}>
              <Skeleton className="size-12 rounded-[10px]" />
              <span className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
              </span>
            </div>
          ))}
        </div>
      )}
      {state === "empty" && empty}
      {state === "ready" && (
        <ul className="divide-muted flex flex-col divide-y">
          {rows!.map(children)}
        </ul>
      )}
    </Swap>
  );
}

function LowStock({ rows }: { rows: SellerDashboard["lowStock"] | undefined }) {
  const t = useT("seller.dashboard");
  return (
    <section aria-label={t("lowStock")} className={cn(PANEL, "flex flex-col")}>
      <div className={HEAD}>
        <h2 className={TITLE}>{t("lowStock")}</h2>
        <MoreLink href={SELLER_NAV.offers.href}>{t("myOffers")}</MoreLink>
      </div>
      <Rows
        rows={rows}
        empty={
          <EmptyState
            size="sm"
            icon={PackageOpenIcon}
            title={t("stockGood")}
            description={t("stockGoodText", { count: 3 })}
          />
        }
      >
        {(o) => (
          <li key={o.offerId} className={ROW}>
            <span className={TILE}>
              {o.image && (
                <Image
                  src={o.image}
                  alt=""
                  fill
                  sizes="48px"
                  draggable={false}
                  className="object-contain p-1"
                />
              )}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <b className="truncate text-sm font-medium">{o.title}</b>
              {o.variant.label && (
                <small className="text-muted-foreground flex items-center gap-1.5 truncate text-[13px]">
                  {o.variant.hex && (
                    <span
                      aria-hidden
                      style={{ background: o.variant.hex }}
                      className="ring-border size-2.5 shrink-0 rounded-full ring-1"
                    />
                  )}
                  {o.variant.label}
                </small>
              )}
            </span>
            <StatusBadge tone={o.stock === 0 ? "danger" : "wait"}>
              {o.stock === 0
                ? t("outOfStock")
                : t.rich("onlyLeft", {
                    n: () => <AnimatedNumber value={o.stock} />,
                  })}
            </StatusBadge>
            <Link
              href={SELLER_NAV.offers.href}
              className={buttonVariants({
                variant: "secondary",
                size: "sm",
                className: "max-md:hidden",
              })}
            >
              {t("restock")}
            </Link>
          </li>
        )}
      </Rows>
    </section>
  );
}

function Latest({ rows }: { rows: SellerDashboard["latest"] | undefined }) {
  const t = useT("seller.dashboard");
  const ta = useT("account.dashboard");
  return (
    <section aria-label={t("latest")} className={cn(PANEL, "flex flex-col")}>
      <div className={HEAD}>
        <h2 className={TITLE}>{t("latest")}</h2>
        <MoreLink href={SELLER_NAV.shipments.href}>
          {t("allShipments")}
        </MoreLink>
      </div>
      <Rows
        rows={rows}
        empty={
          <EmptyState
            size="sm"
            icon={DeliveryTruck01Icon}
            title={t("noShipments")}
            description={t("noShipmentsText")}
          />
        }
      >
        {(s) => (
          <li key={s.id}>
            <Link
              href={`${SELLER_NAV.shipments.href}/${s.id}`}
              className={cn(
                ROW,
                "hover:bg-muted/60 focus-visible:ring-ring relative transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset",
              )}
            >
              <Ripple />
              <span className={TILE}>
                <Image
                  src={s.image}
                  alt=""
                  fill
                  sizes="48px"
                  draggable={false}
                  className="object-contain p-1"
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <b className="truncate text-sm font-medium">{s.orderNumber}</b>
                <small className="text-muted-foreground truncate text-[13px]">
                  {s.itemCount > 1
                    ? ta("more", { item: s.title, count: s.itemCount - 1 })
                    : s.title}
                </small>
              </span>
              <StatusBadge
                tone={SHIP_TONE[s.status]}
                live={SHIP_TONE[s.status] === "progress"}
              >
                {ta(
                  `steps.${s.status === "awaiting_payment" ? "paid" : s.status}`,
                )}
              </StatusBadge>
              <b className="font-price min-w-[72px] text-end text-sm font-bold max-md:hidden">
                <AnimatedNumber value={s.sellerNet} money />
              </b>
              <Icon
                icon={ArrowRight01Icon}
                size={18}
                flip
                className="text-faint shrink-0"
              />
            </Link>
          </li>
        )}
      </Rows>
    </section>
  );
}

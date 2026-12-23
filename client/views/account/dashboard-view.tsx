"use client";

import {
  CreditCardIcon,
  DeliveryTruck01Icon,
  PackageDeliveredIcon,
  PackageProcessIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";

import { LoadingNumber } from "~/components/loading-number";
import { LoadingText } from "~/components/loading-text";
import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { MoreLink } from "~/components/more-link";
import { SeeAll } from "~/components/slider";
import { Swap } from "~/components/swap";
import { ACCOUNT_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { COMMISSION } from "~/modules/requests/queries";
import { formatDate, formatDayTime, formatMonthYear } from "~/lib/dates";
import { formatNumber } from "~/lib/numbers";
import { cn } from "~/lib/utils";
import { useAccountSummary } from "~/modules/account/queries";
import { useMe } from "~/modules/auth/queries";
import { useActiveOrders } from "~/modules/orders/queries";
import type { ActiveOrder } from "~/modules/orders/types";
import {
  ProductCard,
  ProductCardSkeleton,
} from "~/modules/products/components/product-card";
import { useVisits } from "~/modules/visits/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { OrderTiles, WalletCard } from "~/widgets/account-shell/summary-cards";
import { PanelPage } from "~/widgets/account-shell/panel-page";

/** A white panel on desktop; on phones a section under an 8px grey band. */
const PANEL =
  "bg-background max-md:border-muted md:border-border min-w-0 max-md:border-t-8 md:rounded-2xl md:border";
const HEAD =
  "md:border-border flex items-center justify-between gap-3 px-4 pt-4 pb-3 md:min-h-[60px] md:border-b md:px-5 md:py-0";
const TITLE = "flex items-center gap-2 text-[17px] font-bold";

const RECENT = 4;

const STEPS = [
  ["paid", CreditCardIcon],
  ["checking", PackageProcessIcon],
  ["sending", DeliveryTruck01Icon],
  ["delivered", PackageDeliveredIcon],
] as const;

/** The outer corners of cell `i` in the Recently viewed grid of `n`
 * products: one row of 4 on desktop, rows of 2 on phones (filled up to even). */
function cornersOf(i: number, n: number) {
  const cells = n + (n % 2);
  const lastRow = cells - 2;
  return cn(
    i === 0 && "rounded-ss-[11px] md:rounded-s-[15px]",
    i === 1 && "rounded-se-[11px]",
    i === lastRow && "rounded-es-[11px]",
    i === cells - 1 && "rounded-ee-[11px]",
    // Desktop: only the row's two ends.
    i > 0 && "md:rounded-ss-none md:rounded-es-none",
    i !== RECENT - 1 && "md:rounded-se-none md:rounded-ee-none",
    i === RECENT - 1 && "md:rounded-e-[15px]",
  );
}

/**
 * The dashboard (PRD §12.6, boards `AccountOverview`, `MobileAccountDashboard`
 * and their `…Empty`): the greeting, on desktop the wallet and the order
 * tiles (phones have them on the account home), the active orders with a
 * mini stepper per shipment, the recently viewed products and "Sell on
 * Vendora".
 */
export function DashboardView() {
  const t = useT();
  const locale = useLocale() as Locale;
  const user = useMe().data;
  const summary = useAccountSummary().data;
  const visitsQuery = useVisits();
  const visits = (visitsQuery.data ?? []).slice(0, RECENT);

  return (
    <PanelPage
      title={t("shell.dashboard")}
      heading={
        <div className="flex min-h-11 flex-col justify-center px-4 pt-[18px] pb-3.5 md:p-0">
          <h1 className="truncate text-[22px] font-bold md:text-[26px]">
            <LoadingText
              text={
                user &&
                t("account.dashboard.hi", { name: user.name.split(" ")[0]! })
              }
              className="w-40"
            />
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            <LoadingText
              text={
                user &&
                t("account.dashboard.since", {
                  date: formatMonthYear(user.createdAt, locale),
                })
              }
              className="w-44"
            />
          </p>
        </div>
      }
    >
      <div className="flex flex-col md:mt-5 md:gap-5">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-5 max-md:hidden">
          <WalletCard />
          <section
            aria-label={t("account.tilesLabel")}
            className={cn(PANEL, "flex flex-col")}
          >
            <div className={HEAD}>
              <h2 className={TITLE}>{t("account.tilesLabel")}</h2>
              <MoreLink href={ACCOUNT_NAV.orders.href}>
                {t("account.dashboard.allOrders")}
              </MoreLink>
            </div>
            <OrderTiles className="flex-1 px-3 py-3.5" />
          </section>
        </div>

        <section aria-label={t("account.dashboard.active")} className={PANEL}>
          <div className={HEAD}>
            <h2 className={TITLE}>
              {t("account.dashboard.active")}
              <span className="pill-center bg-muted text-badge-text h-[22px] rounded-full px-[9px] text-xs font-semibold">
                <LoadingNumber
                  value={summary?.orders.inProgress}
                  className="w-3"
                />
              </span>
            </h2>
            <MoreLink href={`${ACCOUNT_NAV.orders.href}?tab=active`}>
              {t("account.dashboard.allOrders")}
            </MoreLink>
          </div>
          <ActiveOrders />
        </section>

        {/* Skeleton cards while loading; the section leaves if there are none. */}
        <Collapse show={visitsQuery.isPending || visits.length > 0}>
          <section
            aria-label={t("home.recent")}
            className={cn(PANEL, "max-md:pb-5")}
          >
            <div className={HEAD}>
              <h2 className={TITLE}>{t("home.recent")}</h2>
              <SeeAll href={ACCOUNT_NAV.visits.href} title={t("home.recent")} />
            </div>
            <div className="md:p-5">
              {/* Hairlines are the 1px gaps; empty cells stay white. No
                  clipping: the hover frame and glow reach past the cell, so
                  the outer cells and cards round their own corners. */}
              <Swap id={visitsQuery.isPending ? "loading" : "ready"}>
                {visitsQuery.isPending ? (
                  <ul className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl p-px max-md:mx-4 md:grid-cols-4 md:rounded-2xl">
                    {Array.from({ length: RECENT }, (_, i) => (
                      <li
                        key={i}
                        className={cn(
                          "bg-background",
                          i >= 2 && "max-md:hidden",
                        )}
                      >
                        <ProductCardSkeleton />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="bg-border grid grid-cols-2 gap-px rounded-xl p-px max-md:mx-4 md:grid-cols-4 md:rounded-2xl">
                    {visits.map((product, i) => (
                      <li key={product.id} className="min-w-0">
                        <ProductCard
                          product={product}
                          className={cornersOf(i, visits.length)}
                        />
                      </li>
                    ))}
                    {Array.from({
                      length: (RECENT - visits.length) % RECENT,
                    }).map((_, i) => (
                      <li
                        key={i}
                        aria-hidden
                        className={cn(
                          "bg-background",
                          cornersOf(visits.length + i, visits.length),
                          i >= visits.length % 2 && "max-md:hidden",
                        )}
                      />
                    ))}
                  </ul>
                )}
              </Swap>
            </div>
          </section>
        </Collapse>

        <div className="bg-brand-soft mx-4 mt-3 mb-6 flex items-start gap-3.5 rounded-2xl p-4 md:m-0 md:items-center md:gap-5 md:px-6 md:py-[22px]">
          <span className="bg-brand text-brand-foreground grid size-11 shrink-0 place-items-center rounded-xl md:size-[52px] md:rounded-[14px]">
            <Icon icon={Store01Icon} size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <b className="text-[15px] font-bold md:text-[17px]">
              {t("account.dashboard.sell")}
            </b>
            <span className="text-badge-text text-[13px] leading-[1.45] md:text-sm">
              {t("account.dashboard.sellText", {
                rate: formatNumber(COMMISSION, locale, { style: "percent" }),
              })}
            </span>
            <span className="mt-1 md:hidden">
              <MoreLink href={ACCOUNT_NAV.partner.href}>
                {t("account.dashboard.startSelling")}
              </MoreLink>
            </span>
          </span>
          <Link
            href={ACCOUNT_NAV.partner.href}
            className={buttonVariants({
              variant: "primary",
              className: "max-md:hidden",
            })}
          >
            {t("account.dashboard.startSelling")}
          </Link>
        </div>
      </div>
    </PanelPage>
  );
}

/** The orders on their way. While loading, skeletons only when the tiles say
 * there are some. */
function ActiveOrders() {
  const t = useT("account.dashboard");
  const { data, isPending } = useActiveOrders();
  const state = isPending ? "loading" : data?.length ? "ready" : "empty";
  return (
    <Swap id={state}>
      {state === "loading" && <OrderBlockSkeleton />}
      {state === "empty" && (
        <EmptyState
          size="sm"
          icon={DeliveryTruck01Icon}
          title={t("none")}
          description={t("noneText")}
        />
      )}
      {state === "ready" &&
        data!.map((order, i) => (
          <OrderBlock key={order.id} order={order} first={i === 0} />
        ))}
    </Swap>
  );
}

function OrderBlock({ order, first }: { order: ActiveOrder; first: boolean }) {
  const t = useT("account.dashboard");
  const locale = useLocale() as Locale;
  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-4 pt-3.5 pb-4 md:gap-3.5 md:px-5 md:py-[18px]",
        !first && "border-border border-t",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="truncate text-sm font-bold md:text-[15px]">
            {t("order", { number: order.number })}
          </b>
          <small className="text-muted-foreground text-xs md:text-[13px]">
            {t("placed", {
              date: formatDate(order.createdAt, locale),
              count: order.shipments.length,
            })}
          </small>
        </span>
        <MoreLink href={`${ACCOUNT_NAV.orders.href}/${order.id}`}>
          {t("details")}
        </MoreLink>
      </div>
      <ul className="border-border divide-border divide-y rounded-[14px] border">
        {order.shipments.map((s) => (
          <ShipmentRow key={s.id} shipment={s} />
        ))}
      </ul>
    </div>
  );
}

function ShipmentRow({
  shipment: s,
}: {
  shipment: ActiveOrder["shipments"][number];
}) {
  const t = useT("account.dashboard");
  const locale = useLocale() as Locale;
  const at = STEPS.findIndex(([step]) => step === s.status);
  const when =
    s.status === "cancelled"
      ? ""
      : s.status === "delivered"
        ? t("on", { date: formatDate(s.since, locale) })
        : t("sinceTime", { time: formatDayTime(s.since, locale) });
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2.5 p-3 md:flex-nowrap md:gap-3.5 md:py-3 md:ps-3 md:pe-4">
      <span className="border-border relative size-[52px] shrink-0 rounded-[10px] border">
        <Image
          src={s.item.image}
          alt=""
          fill
          sizes="52px"
          draggable={false}
          className="object-contain p-1"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <b className="truncate text-sm font-medium">
          {s.itemCount > 1
            ? t("more", { item: s.item.title, count: s.itemCount - 1 })
            : s.item.title}
        </b>
        <small className="text-muted-foreground truncate text-xs md:text-[13px]">
          {t.rich("line", {
            store: s.store.name,
            status: t(`steps.${s.status}`),
            when,
            b: (chunks) => (
              <b className="text-foreground font-semibold">{chunks}</b>
            ),
          })}
        </small>
        {s.trackingNumber && (
          <small className="text-muted-foreground truncate text-xs md:text-[13px]">
            {t.rich("tracking", {
              number: s.trackingNumber,
              b: (chunks) => (
                <b className="text-foreground font-semibold">{chunks}</b>
              ),
            })}
          </small>
        )}
      </span>
      <ol
        aria-label={t(`steps.${s.status}`)}
        className="flex shrink-0 items-center max-md:basis-full max-md:ps-16"
      >
        {STEPS.map(([step, icon], i) => {
          const done =
            s.status !== "cancelled" && (i < at || s.status === "delivered");
          const on = !done && i === at;
          const lineOn =
            s.status !== "cancelled" && (i <= at || s.status === "delivered");
          return (
            <Tooltip key={step}>
              <TooltipTrigger
                render={<li />}
                aria-label={t(`steps.${step}`)}
                className={cn(
                  "relative grid size-7 place-items-center rounded-full",
                  i > 0 &&
                    "ms-[22px] before:absolute before:end-[calc(100%+3px)] before:top-[13px] before:h-0.5 before:w-4 before:rounded-full",
                  i > 0 && (lineOn ? "before:bg-brand" : "before:bg-border"),
                  done
                    ? "bg-brand-soft text-brand"
                    : on
                      ? "bg-brand text-brand-foreground ring-brand-soft ring-3"
                      : "bg-muted text-faint",
                )}
              >
                <Icon icon={icon} size={15} />
              </TooltipTrigger>
              <TooltipContent>{t(`steps.${step}`)}</TooltipContent>
            </Tooltip>
          );
        })}
      </ol>
    </li>
  );
}

/** One order block while loading, piece by piece: its number, date and
 * Details, and a shipment row with photo, two lines and the 4 steps. */
function OrderBlockSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col gap-3 px-4 pt-3.5 pb-4 md:gap-3.5 md:px-5 md:py-[18px]"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-44" />
        </span>
        <Skeleton className="h-4 w-14" />
      </div>
      <div className="border-border flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-[14px] border p-3 md:flex-nowrap md:gap-3.5 md:py-3 md:ps-3 md:pe-4">
        <span className="border-border grid size-[52px] shrink-0 place-items-center rounded-[10px] border">
          <Skeleton className="size-9 rounded-md" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-3.5 w-48 max-w-full" />
          <Skeleton className="h-3 w-60 max-w-full" />
        </span>
        <span className="flex shrink-0 items-center gap-[7px] max-md:basis-full max-md:ps-16">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="flex items-center gap-[7px]">
              {i > 0 && <Skeleton className="h-0.5 w-4 rounded-full" />}
              <Skeleton className="size-7 rounded-full" />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

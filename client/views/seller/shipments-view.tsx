"use client";

import {
  ArrowRight01Icon,
  DeliveryTruck01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import Image from "next/image";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { SELLER_NAV } from "~/config/nav";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { SHIP_TONE } from "~/modules/orders/components/order-card";
import { useSellerShipments } from "~/modules/seller/queries";
import {
  SHIPMENT_TABS,
  type SellerShipmentRow,
  type ShipmentTab,
} from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { Tabs, TabsIndicator, TabsList, TabsTrigger } from "~/ui/tabs";
import { Search } from "~/views/account/orders-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const params = {
  tab: parseAsStringLiteral(SHIPMENT_TABS).withDefault("active"),
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint, as My offers. */
const PANEL_PHONE = "(max-width: 767.98px)";
const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[72px] border-t px-3 align-middle";

/**
 * Shipments (PRD §12.7, boards `SellerShipments`, `MobileSellerShipments`
 * and their `…Empty`): Active / Delivered / Cancelled with counts, search by
 * order number, a table on desktop and rows on phones; each opens its page.
 * The store channel keeps it live.
 */
export function SellerShipmentsView() {
  const t = useT("seller.shipments");
  const [{ tab, q, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useSellerShipments(tab, q, phone ? null : page, phone !== null);
  const { data, isPending, isError, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  const rows = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const state = isError
    ? "error"
    : isPending
      ? "loading"
      : rows.length
        ? "ready"
        : "empty";
  const setPage = (next: number) => {
    void setParams({ page: next === 1 ? null : next });
    scrollToTop(panel.current);
  };
  const search = (className: string) => (
    <Search
      q={q}
      busy={!!q && isFetching}
      onSearch={(next) => void setParams({ q: next || null, page: null })}
      className={className}
    />
  );

  return (
    <PanelPage
      title={t("title")}
      back="/seller"
      heading={
        <div className="max-md:hidden">
          <h1 className="text-[26px] font-bold">{t("title")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
        </div>
      }
    >
      <section
        ref={panel}
        aria-label={t("title")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: ShipmentTab) =>
            void setParams({
              tab: value === "active" ? null : value,
              page: null,
            })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:gap-1 md:px-3">
            <TabsList className="relative flex flex-1 items-stretch md:flex-none md:gap-1 max-md:[&>*]:flex-1">
              {SHIPMENT_TABS.map((value) => (
                <TabButton
                  key={value}
                  value={value}
                  count={meta?.counts[value]}
                  label={t(`tabs.${value}`)}
                />
              ))}
              <TabsIndicator
                style={{
                  left: "calc(var(--active-tab-left) + var(--tab-inset))",
                  width: "calc(var(--active-tab-width) - 2 * var(--tab-inset))",
                }}
                className="bg-brand absolute bottom-0 h-0.5 rounded-full transition-[left,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] [--tab-inset:8px] motion-reduce:transition-none md:[--tab-inset:12px]"
              />
            </TabsList>
            {search("ms-auto self-center max-md:hidden")}
          </div>
        </Tabs>
        <div className="mx-4 my-3 md:hidden">{search("w-full")}</div>

        <Swap id={`${tab}-${q}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <EmptyState
              icon={DeliveryTruck01Icon}
              title={t("loadFailed")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void query.refetch()}
                >
                  {t("retry")}
                </Button>
              }
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={DeliveryTruck01Icon}
              title={t("empty")}
              description={q ? t("noMatch", { q }) : t(`emptyText.${tab}`)}
            />
          )}
          {state === "ready" &&
            (phone ? (
              <ul className="flex flex-col">
                {rows.map((s) => (
                  <PhoneRow key={s.id} shipment={s} />
                ))}
              </ul>
            ) : (
              <ShipmentsTable rows={rows} />
            ))}
        </Swap>

        {state === "ready" && meta && (
          <>
            <PanelPager
              page={meta.page}
              limit={meta.limit}
              total={meta.total}
              onPage={setPage}
            />
            {phone && (
              <LoadingMore
                more={query.hasNextPage}
                busy={isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </section>
    </PanelPage>
  );
}

/** A panel tab with its count, shared with the admin's Orders. */
export function TabButton({
  value,
  count,
  label,
}: {
  value: string;
  /** Missing while loading: a skeleton pill. */
  count: number | undefined;
  label: string;
}) {
  const hydrated = useHydrated();
  const locale = useLocale() as Locale;
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="text-muted-foreground hover:text-foreground data-active:text-foreground focus-visible:ring-ring relative flex h-12 shrink-0 items-center justify-center gap-[5px] rounded-sm px-2 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 md:h-[52px] md:gap-2 md:px-3 md:text-sm"
    >
      {label}
      {count === undefined ? (
        <span className="skeleton size-[18px] shrink-0 rounded-full md:size-5" />
      ) : (
        // The final value holds the pill's width while it counts up, so
        // the tabs and their underline never move (owner, 2026-12-24).
        <span className="pill-center bg-muted text-badge-text grid h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold tabular-nums md:h-5 md:min-w-5 md:px-1.5 [&>*]:col-start-1 [&>*]:row-start-1">
          <span aria-hidden className="invisible">
            {formatNumber(count, locale)}
          </span>
          <AnimatedNumber value={count} className="text-center" />
        </span>
      )}
    </TabsTrigger>
  );
}

const hrefOf = (s: SellerShipmentRow) => `${SELLER_NAV.shipments.href}/${s.id}`;

function Status({ shipment: s }: { shipment: SellerShipmentRow }) {
  const t = useT("account.dashboard.steps");
  const tone = SHIP_TONE[s.status];
  return (
    <StatusBadge tone={tone} live={tone === "progress"}>
      {t(s.status === "awaiting_payment" ? "paid" : s.status)}
    </StatusBadge>
  );
}

/** Up to 3 item photos, ×qty on the ones bought more than once. */
function Thumbs({ shipment: s }: { shipment: SellerShipmentRow }) {
  const locale = useLocale() as Locale;
  return (
    <span className="flex gap-1.5">
      {s.items.map((item, i) => (
        <span
          key={i}
          title={item.title}
          className="border-muted bg-background relative size-10 shrink-0 rounded-[10px] border"
        >
          <Image
            src={item.image}
            alt={item.title}
            fill
            sizes="40px"
            draggable={false}
            className="rounded-[10px] object-contain p-1"
          />
          {item.qty > 1 && (
            <i className="pill-center bg-foreground text-background absolute -end-1.5 -top-1.5 h-[18px] min-w-[18px] rounded-full px-1 text-[10px] font-bold not-italic">
              ×{formatNumber(item.qty, locale)}
            </i>
          )}
        </span>
      ))}
    </span>
  );
}

function ShipmentsTable({ rows }: { rows: SellerShipmentRow[] }) {
  const t = useT("seller.shipments");
  const locale = useLocale() as Locale;
  const router = useRouter();
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, "ps-5")}>
            {t("cols.order")}
          </th>
          <th scope="col" className={TH}>
            {t("cols.buyer")}
          </th>
          <th scope="col" className={TH}>
            {t("cols.items")}
          </th>
          <th scope="col" className={cn(TH, "w-[140px]")}>
            {t("cols.status")}
          </th>
          <th scope="col" className={cn(TH, "w-[120px] text-end")}>
            {t("cols.net")}
          </th>
          <th scope="col" className={cn(TH, "w-[64px] pe-5")}>
            <span className="sr-only">{t("cols.open")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr
            key={s.id}
            onClick={() => router.push(hrefOf(s))}
            className="hover:bg-muted/60 cursor-pointer transition-colors duration-200"
          >
            <td className={cn(TD, "ps-5")}>
              <b className="block text-sm font-semibold">{s.orderNumber}</b>
              <small className="text-muted-foreground text-[13px]">
                {formatDayMonth(s.paidAt, locale)}
              </small>
            </td>
            <td className={TD}>
              <span className="block truncate text-sm">{s.buyer.name}</span>
              <small className="text-muted-foreground text-[13px]">
                {s.buyer.city}
              </small>
            </td>
            <td className={TD}>
              <Thumbs shipment={s} />
            </td>
            <td className={TD}>
              <Status shipment={s} />
            </td>
            <td className={cn(TD, "text-end")}>
              <AnimatedNumber
                value={s.sellerNet}
                money
                className="font-price block text-sm font-bold"
              />
              <small className="text-muted-foreground text-[13px]">
                {t("of", { amount: formatMoney(s.subtotal, locale) })}
              </small>
            </td>
            <td className={cn(TD, "pe-5")}>
              <Link
                href={hrefOf(s)}
                aria-label={t("open", { number: s.orderNumber })}
                onClick={(e) => e.stopPropagation()}
                className="text-faint hover:bg-muted hover:text-foreground focus-visible:ring-ring grid size-9 place-items-center rounded-[10px] transition-colors duration-200 outline-none focus-visible:ring-2"
              >
                <Icon icon={ArrowRight01Icon} size={18} flip />
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PhoneRow({ shipment: s }: { shipment: SellerShipmentRow }) {
  const locale = useLocale() as Locale;
  return (
    <li className="border-border border-t first:border-t-0">
      <Link
        href={hrefOf(s)}
        className="focus-visible:ring-ring relative flex flex-col gap-2.5 px-4 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Ripple />
        <span className="flex items-center justify-between gap-3">
          <Status shipment={s} />
          <AnimatedNumber
            value={s.sellerNet}
            money
            className="font-price text-sm font-bold"
          />
        </span>
        <span className="flex flex-col gap-0.5">
          <b className="text-sm font-semibold">{s.orderNumber}</b>
          <small className="text-muted-foreground text-[13px]">
            {[s.buyer.name, s.buyer.city, formatDayMonth(s.paidAt, locale)]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </span>
        <Thumbs shipment={s} />
      </Link>
    </li>
  );
}

export function RowsSkeleton() {
  return (
    <ul aria-hidden className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <li
          key={i}
          className="border-border flex items-center gap-4 border-t px-4 py-4 first:border-t-0 md:px-5"
        >
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3.5 w-20" />
          </div>
          <Skeleton className="size-10 rounded-[10px] max-md:hidden" />
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-4 w-16" />
        </li>
      ))}
    </ul>
  );
}

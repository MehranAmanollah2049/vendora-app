"use client";

import { ArrowRight01Icon, Invoice01Icon } from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef, useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { Initials } from "~/modules/auth/components/initials";
import { useAdminOrders } from "~/modules/admin/queries";
import {
  ORDER_PAYMENTS,
  ORDER_VIEWS,
  SHIPMENT_STATUSES,
  type AdminOrderRow,
  type AdminShipmentRow,
  type OrderView,
} from "~/modules/admin/types";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tabs, TabsIndicator, TabsList } from "~/ui/tabs";
import { Search } from "~/views/account/orders-view";
import { RowsSkeleton, TabButton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { PaymentBadge, ShipmentBadge } from "./order-badges";

const params = {
  view: parseAsStringLiteral(ORDER_VIEWS).withDefault("orders"),
  q: parseAsString.withDefault(""),
  store: parseAsString.withDefault(""),
  status: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint, as the seller's shipments. */
const PANEL_PHONE = "(max-width: 767.98px)";
const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[72px] border-t px-3 align-middle";
const orderHref = (id: string) => `${ADMIN_NAV.orders.href}/${id}`;

/**
 * Orders (PRD §12.8, boards `AdminOrders`, `MobileAdminOrders` and their
 * `…Empty`): every order, or every shipment with a store filter, searchable
 * by order number or buyer; each row opens its order.
 */
export function AdminOrdersView() {
  const t = useT("admin.orders");
  const ts = useT("account.dashboard.steps");
  const [{ view, q, store, status, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminOrders(
    view,
    q,
    store,
    status,
    phone ? null : page,
    phone !== null,
  );
  const { data, isPending, isError, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  // A tab's counts stay while another tab loads: the tabs never jump.
  const [counts, setCounts] = useState(meta?.counts);
  if (meta?.counts && meta.counts !== counts) setCounts(meta.counts);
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
  const statusSelect = (
    <ResponsiveSelect
      size="sm"
      sheet
      label={t("status")}
      value={status}
      onValueChange={(next) =>
        void setParams({ status: next || null, page: null })
      }
      options={[
        { value: "", label: t("allStatuses") },
        ...(view === "orders"
          ? ORDER_PAYMENTS.map((value) => ({
              value,
              label: t(`pay.${value}`),
            }))
          : SHIPMENT_STATUSES.map((value) => ({
              value,
              label: value === "awaiting_payment" ? t("notPaid") : ts(value),
            }))),
      ]}
      className="shrink-0 max-md:h-11 max-md:min-w-0 max-md:flex-1 md:w-[180px]"
    />
  );
  const storeSelect = view === "shipments" && (
    <ResponsiveSelect
      size="sm"
      sheet
      label={t("store")}
      value={store}
      onValueChange={(next) =>
        void setParams({ store: next || null, page: null })
      }
      options={[
        { value: "", label: t("allStores") },
        ...(meta?.stores ?? []).map((s) => ({ value: s.id, label: s.name })),
      ]}
      className="shrink-0 max-md:h-11 max-md:min-w-0 max-md:flex-1 md:w-[180px]"
    />
  );
  const search = (
    <Search
      q={q}
      busy={!!q && isFetching}
      label={t("search")}
      onSearch={(next) => void setParams({ q: next || null, page: null })}
      className="max-md:min-w-0 max-md:flex-1"
    />
  );

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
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
          value={view}
          onValueChange={(value: OrderView) =>
            void setParams({
              view: value === "orders" ? null : value,
              store: null,
              status: null,
              page: null,
            })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:gap-1 md:px-3">
            <TabsList
              aria-label={t("tabsLabel")}
              className="relative flex flex-1 items-stretch md:flex-none md:gap-1 max-md:[&>*]:flex-1"
            >
              {ORDER_VIEWS.map((value) => (
                <TabButton
                  key={value}
                  value={value}
                  count={counts?.[value]}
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
            <div className="ms-auto flex items-center gap-2 self-center max-md:hidden">
              {search}
              {storeSelect}
              {statusSelect}
            </div>
          </div>
        </Tabs>
        {/* Phones: search and one select share a row; two selects get
            their own (PRD §12.8). */}
        <div className="mx-4 my-3 flex flex-col gap-2 md:hidden">
          {storeSelect ? (
            <>
              {/* Its own row: `flex-1` would squash it in the column. */}
              <div className="flex">{search}</div>
              <div className="flex gap-2">
                {storeSelect}
                {statusSelect}
              </div>
            </>
          ) : (
            <div className="flex gap-2">
              {search}
              <div className="w-[136px] shrink-0 [&>*]:w-full">
                {statusSelect}
              </div>
            </div>
          )}
        </div>

        <Swap
          id={`${view}-${q}-${store}-${status}-${phone ? "" : page}-${state}`}
        >
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <EmptyState
              icon={Invoice01Icon}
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
              icon={Invoice01Icon}
              title={q || store || status ? t("noMatch") : t("empty")}
              description={
                q || store || status ? t("noMatchText") : t("emptyText")
              }
            />
          )}
          {state === "ready" &&
            (view === "orders" ? (
              <OrderRows rows={rows as AdminOrderRow[]} phone={!!phone} />
            ) : (
              <ShipmentRows rows={rows as AdminShipmentRow[]} phone={!!phone} />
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

/** Two lines in a cell: the main text and a grey one under it. */
function Cell({
  main,
  sub,
  bold,
}: {
  main: ReactNode;
  sub: ReactNode;
  bold?: boolean;
}) {
  return (
    <>
      <span className={cn("block truncate text-sm", bold && "font-semibold")}>
        {main}
      </span>
      <small className="text-muted-foreground block truncate text-[13px]">
        {sub}
      </small>
    </>
  );
}

function Person({
  name,
  src,
  sub,
}: {
  name: string;
  src: string | null;
  sub: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Initials name={name} src={src} className="size-8 text-[11px]" />
      <span className="min-w-0">
        <Cell main={name} sub={sub} />
      </span>
    </span>
  );
}

function Table({
  cols,
  children,
}: {
  /** Name and width class; the last is the total, at the end. */
  cols: [string, string?][];
  children: ReactNode;
}) {
  const t = useT("admin.orders");
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          {cols.map(([name, width], i) => (
            <th
              key={name}
              scope="col"
              className={cn(
                TH,
                width,
                i === 0 && "ps-5",
                i === cols.length - 1 && "text-end",
              )}
            >
              {name}
            </th>
          ))}
          <th scope="col" className={cn(TH, "w-[64px] pe-5")}>
            <span className="sr-only">{t("cols.open")}</span>
          </th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

/** A desktop row that opens the order, ending with the chevron column. */
function Row({
  orderId,
  number,
  children,
}: {
  orderId: string;
  number: string;
  children: ReactNode;
}) {
  const t = useT("admin.orders");
  const router = useRouter();
  return (
    <tr
      onClick={() => router.push(orderHref(orderId))}
      className="group/row hover:bg-muted/60 cursor-pointer transition-colors duration-200"
    >
      {children}
      <td className={cn(TD, "pe-5")}>
        <Link
          href={orderHref(orderId)}
          aria-label={t("open", { number })}
          onClick={(e) => e.stopPropagation()}
          className="text-faint group-hover/row:text-foreground focus-visible:ring-ring grid size-9 place-items-center rounded-[10px] transition-[color,translate] duration-200 outline-none group-hover/row:translate-x-[3px] focus-visible:ring-2 rtl:group-hover/row:-translate-x-[3px]"
        >
          <Icon icon={ArrowRight01Icon} size={18} flip />
        </Link>
      </td>
    </tr>
  );
}

/** A phone row: title and total, a grey line, the status pill, and the
 * chevron that says it opens (owner, 2026-12-24). */
function PhoneRow({
  orderId,
  title,
  sub,
  amount,
  badge,
}: {
  orderId: string;
  title: ReactNode;
  sub: ReactNode;
  amount: number;
  badge: ReactNode;
}) {
  return (
    <li className="border-border border-t first:border-t-0">
      <Link
        href={orderHref(orderId)}
        className="focus-visible:ring-ring relative flex items-center gap-3 py-3.5 ps-4 pe-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Ripple />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center justify-between gap-3">
            <b className="truncate text-sm font-semibold">{title}</b>
            <AnimatedNumber
              value={amount}
              money
              className="font-price shrink-0 text-sm font-bold"
            />
          </span>
          <span className="flex items-center justify-between gap-3">
            <small className="text-muted-foreground truncate text-[13px]">
              {sub}
            </small>
            {badge}
          </span>
        </span>
        <Icon
          icon={ArrowRight01Icon}
          size={18}
          flip
          className="text-faint shrink-0"
        />
      </Link>
    </li>
  );
}

function OrderRows({ rows, phone }: { rows: AdminOrderRow[]; phone: boolean }) {
  const t = useT("admin.orders");
  const locale = useLocale() as Locale;
  if (phone) {
    return (
      <ul className="flex flex-col">
        {rows.map((o) => (
          <PhoneRow
            key={o.id}
            orderId={o.id}
            title={o.number}
            sub={
              <>
                <bdi>{o.buyer.name}</bdi> ·{" "}
                {formatDayMonth(o.createdAt, locale)}
              </>
            }
            amount={o.total}
            badge={<PaymentBadge status={o.status} />}
          />
        ))}
      </ul>
    );
  }
  return (
    <Table
      cols={[
        [t("cols.order")],
        [t("cols.buyer")],
        [t("cols.stores")],
        [t("cols.payment"), "w-[180px]"],
        [t("cols.total"), "w-[120px]"],
      ]}
    >
      {rows.map((o) => (
        <Row key={o.id} orderId={o.id} number={o.number}>
          <td className={cn(TD, "ps-5")}>
            <Cell
              bold
              main={o.number}
              sub={formatDayMonth(o.createdAt, locale)}
            />
          </td>
          <td className={TD}>
            <Person
              name={o.buyer.name}
              src={o.buyer.avatarUrl}
              sub={o.buyer.city}
            />
          </td>
          <td className={TD}>
            <Cell
              main={new Intl.ListFormat(locale, { type: "unit" }).format(
                o.stores.map((s) => s.name),
              )}
              sub={t("shipmentCount", { count: o.stores.length })}
            />
          </td>
          <td className={TD}>
            <span className="flex flex-col items-start gap-1">
              <PaymentBadge status={o.status} />
              <small className="text-muted-foreground text-[13px]">
                {t(`method.${o.paymentMethod}`)}
              </small>
            </span>
          </td>
          <td className={cn(TD, "text-end")}>
            <AnimatedNumber
              value={o.total}
              money
              className="font-price text-sm font-bold"
            />
          </td>
        </Row>
      ))}
    </Table>
  );
}

function ShipmentRows({
  rows,
  phone,
}: {
  rows: AdminShipmentRow[];
  phone: boolean;
}) {
  const t = useT("admin.orders");
  const locale = useLocale() as Locale;
  if (phone) {
    return (
      <ul className="flex flex-col">
        {rows.map((s) => (
          <PhoneRow
            key={s.id}
            orderId={s.orderId}
            title={
              <>
                {s.orderNumber} · <bdi>{s.store.name}</bdi>
              </>
            }
            sub={
              <>
                <bdi>{s.buyer.name}</bdi> ·{" "}
                {formatDayMonth(s.createdAt, locale)}
              </>
            }
            amount={s.subtotal}
            badge={<ShipmentBadge status={s.status} />}
          />
        ))}
      </ul>
    );
  }
  return (
    <Table
      cols={[
        [t("cols.shipment")],
        [t("cols.store")],
        [t("cols.buyer")],
        [t("cols.status"), "w-[190px]"],
        [t("cols.total"), "w-[120px]"],
      ]}
    >
      {rows.map((s) => (
        <Row key={s.id} orderId={s.orderId} number={s.orderNumber}>
          <td className={cn(TD, "ps-5")}>
            <Cell
              bold
              main={s.orderNumber}
              sub={formatDayMonth(s.createdAt, locale)}
            />
          </td>
          <td className={TD}>
            <span className="flex min-w-0 items-center gap-2.5">
              <StoreLogo store={s.store} size={32} />
              <span className="min-w-0">
                <Cell
                  main={s.store.name}
                  sub={
                    s.store.isPlatform ? t("platform") : (s.store.owner ?? "")
                  }
                />
              </span>
            </span>
          </td>
          <td className={TD}>
            <Person
              name={s.buyer.name}
              src={s.buyer.avatarUrl}
              sub={s.buyer.city}
            />
          </td>
          <td className={TD}>
            <ShipmentBadge status={s.status} />
          </td>
          <td className={cn(TD, "text-end")}>
            <AnimatedNumber
              value={s.subtotal}
              money
              className="font-price text-sm font-bold"
            />
          </td>
        </Row>
      ))}
    </Table>
  );
}

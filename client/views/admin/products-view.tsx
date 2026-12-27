"use client";

import { AnimatePresence } from "motion/react";
import {
  Add01Icon,
  ArrowRight01Icon,
  GitMergeIcon,
  MoreHorizontalIcon,
  PackageIcon,
  PencilEdit02Icon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef, useState, type ReactNode } from "react";

import { MovingRow } from "~/components/moving";
import { EmptyState } from "~/components/empty-state";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth } from "~/lib/dates";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useAdminProducts } from "~/modules/admin/queries";
import {
  PRODUCT_TABS,
  type AdminProductRow,
  type ProductTab,
} from "~/modules/admin/types";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/ui/popover";
import { Ripple } from "~/ui/ripple";
import { Tabs, TabsIndicator, TabsList } from "~/ui/tabs";
import { Search } from "~/views/account/orders-view";
import { RowsSkeleton, TabButton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  MergeDialog,
  ProductBadge,
  Thumb,
  useConfirm,
  useProductConfirms,
} from "./product-parts";
import { AutoTimer, useAutoOn } from "./admin-parts";

const params = {
  tab: parseAsStringLiteral(PRODUCT_TABS).withDefault("pending"),
  q: parseAsString.withDefault(""),
  store: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
const PANEL_PHONE = "(max-width: 767.98px)";
const TH = "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
const TD = "border-border h-[72px] border-t px-3 align-middle";
const MENU_ROW =
  "hover:bg-muted focus-visible:ring-ring relative flex h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:h-9 md:text-[13px]";
export const NEW_PRODUCT = `${ADMIN_NAV.products.href}/new`;
export const productHref = (id: string) => `${ADMIN_NAV.products.href}/${id}`;

/**
 * Products (PRD §12.8, boards `AdminProducts`, `MobileAdminProducts` and
 * their `…Empty`): the shared catalog by status, In review first (sellers'
 * submissions and their new colors). Every row opens the product's page;
 * live and hidden ones have Edit, Merge and Hide / Show in their ⋯.
 */
export function AdminProductsView() {
  const t = useT("admin.products");
  const [{ tab, q, store, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminProducts(
    tab,
    q,
    store,
    phone ? null : page,
    phone !== null,
  );
  const { data, isPending, isError, isFetching } = query;
  const meta = data?.pages[0]?.meta;
  // A tab's counts stay while another tab loads: the tabs never jump.
  const [counts, setCounts] = useState(meta?.counts);
  if (meta?.counts && meta.counts !== counts) setCounts(meta.counts);
  const [stores, setStores] = useState(meta?.stores);
  if (meta?.stores && meta.stores !== stores) setStores(meta.stores);
  const filtered = !!(q || store);
  const search = (
    <Search
      q={q}
      busy={!!q && isFetching}
      label={t("search")}
      onSearch={(next) => void setParams({ q: next || null, page: null })}
      className="max-md:min-w-0 max-md:flex-1"
    />
  );
  const storeSelect = (
    <ResponsiveSelect
      size="sm"
      sheet
      label={t("cols.by")}
      value={store}
      onValueChange={(next) =>
        void setParams({ store: next || null, page: null })
      }
      options={[
        { value: "", label: t("allStores") },
        { value: "admin", label: t("byAdmin") },
        ...(stores ?? []).map((s) => ({ value: s.id, label: s.name })),
      ]}
      className="shrink-0 max-md:h-11 max-md:w-full md:w-[180px]"
    />
  );
  const rows = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const [merging, setMerging] = useState<string | null>(null);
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
  const add = (
    <Link href={NEW_PRODUCT} className={buttonVariants({ variant: "primary" })}>
      <Ripple />
      <Icon icon={Add01Icon} size={18} />
      {t("add")}
    </Link>
  );

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={
        <div className="flex items-start justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{t("title")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t("intro")}</p>
          </div>
          {add}
        </div>
      }
      action={
        <Link
          href={NEW_PRODUCT}
          aria-label={t("add")}
          className={buttonVariants({ variant: "icon" })}
        >
          <Icon icon={Add01Icon} />
        </Link>
      }
    >
      <section
        ref={panel}
        aria-label={t("title")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: ProductTab) =>
            void setParams({
              tab: value === "pending" ? null : value,
              page: null,
            })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:px-3">
            <TabsList
              aria-label={t("tabsLabel")}
              className="relative flex flex-1 items-stretch md:flex-none md:gap-1 max-md:[&>*]:flex-1"
            >
              {PRODUCT_TABS.map((value) => (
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
            </div>
          </div>
        </Tabs>
        {/* Phones: search and the select share one row (PRD §12.8). */}
        <div className="mx-4 my-3 flex gap-2 md:hidden">
          {search}
          <div className="w-[136px] shrink-0">{storeSelect}</div>
        </div>

        <Swap id={`${tab}-${q}-${store}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <EmptyState
              icon={PackageIcon}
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
              icon={PackageIcon}
              title={t(
                filtered
                  ? "noMatch"
                  : tab === "pending"
                    ? "emptyQueue"
                    : "empty",
              )}
              description={t(
                filtered
                  ? "noMatchText"
                  : tab === "pending"
                    ? "emptyQueueText"
                    : "emptyText",
              )}
              action={filtered ? undefined : add}
            />
          )}
          {state === "ready" &&
            (phone ? (
              <ul className="flex flex-col">
                <AnimatePresence initial={false}>
                  {rows.map((p) => (
                    <PhoneRow key={p.id} product={p} />
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <DesktopTable
                rows={rows}
                pending={tab === "pending"}
                onMerge={setMerging}
              />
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
      <MergeDialog id={merging} onClose={() => setMerging(null)} />
    </PanelPage>
  );
}

/** "TechHub · Seller", or Vendora's admins for their own. */
function useByLine() {
  const t = useT("admin.products");
  return (p: Pick<AdminProductRow, "by">) => (p.by ? p.by.name : t("byAdmin"));
}

/** The grey line under a status: why it was rejected, or new colors. */
function useStatusNote() {
  const t = useT("admin.products");
  return (p: AdminProductRow) =>
    p.status === "rejected"
      ? p.reason
      : p.status === "approved" && p.newColors
        ? t("newColors", { count: p.newColors })
        : null;
}

function DesktopTable({
  rows,
  pending,
  onMerge,
}: {
  rows: AdminProductRow[];
  pending: boolean;
  onMerge: (id: string) => void;
}) {
  const t = useT("admin.products");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const byLine = useByLine();
  const note = useStatusNote();
  const on = useAutoOn();
  return (
    <table className="w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, "ps-5")}>
            {t("cols.product")}
          </th>
          <th scope="col" className={cn(TH, "w-[190px]")}>
            {t("cols.by")}
          </th>
          <th scope="col" className={cn(TH, "w-[130px]")}>
            {t(pending ? "cols.sent" : "cols.offers")}
          </th>
          <th scope="col" className={cn(TH, "w-[200px]")}>
            {t("cols.status")}
          </th>
          <th scope="col" className={cn(TH, "w-[108px] pe-5")}>
            <span className="sr-only">{t("cols.actions")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <AnimatePresence initial={false}>
          {rows.map((p) => {
            const sub = note(p);
            return (
              <MovingRow
                as="tr"
                key={p.id}
                onClick={() => router.push(productHref(p.id))}
                className="group/row hover:bg-muted/60 cursor-pointer transition-colors duration-200"
              >
                <td className={cn(TD, "ps-5")}>
                  <span className="flex min-w-0 items-center gap-3">
                    <Thumb src={p.image} size="sm" />
                    <span className="min-w-0">
                      <b className="block truncate text-sm font-semibold">
                        {p.title}
                      </b>
                      <small className="text-muted-foreground block truncate text-[13px]">
                        {[p.brand, p.category].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                  </span>
                </td>
                <td className={TD}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    {p.by && <StoreLogo store={p.by} size={28} />}
                    <span className="min-w-0">
                      <span className="block truncate text-sm">
                        {byLine(p)}
                      </span>
                      <small className="text-muted-foreground block truncate text-[13px]">
                        {t(p.by && !p.by.isPlatform ? "seller" : "admin")}
                      </small>
                    </span>
                  </span>
                </td>
                <td className={cn(TD, "text-sm")}>
                  {pending
                    ? formatDayMonth(p.createdAt, locale)
                    : t("offerCount", { count: p.offerCount })}
                </td>
                <td className={TD}>
                  <span className="flex min-w-0 flex-col items-start gap-1">
                    <ProductBadge
                      status={p.status}
                      newColors={p.newColors}
                      live={on && !!p.autoAt}
                    />
                    <AutoTimer at={p.autoAt} />
                    {sub && (
                      <small className="text-muted-foreground block max-w-full truncate text-[13px]">
                        {sub}
                      </small>
                    )}
                  </span>
                </td>
                <td className={cn(TD, "pe-5")}>
                  <span className="flex items-center justify-end gap-1">
                    {(p.status === "approved" || p.status === "hidden") && (
                      <RowMenu product={p} onMerge={() => onMerge(p.id)} />
                    )}
                    <Link
                      href={productHref(p.id)}
                      aria-label={t("open", { name: p.title })}
                      onClick={(e) => e.stopPropagation()}
                      className="text-faint group-hover/row:text-foreground focus-visible:ring-ring grid size-9 place-items-center rounded-[10px] transition-[color,translate] duration-200 outline-none group-hover/row:translate-x-[3px] focus-visible:ring-2 rtl:group-hover/row:-translate-x-[3px]"
                    >
                      <Icon icon={ArrowRight01Icon} size={18} flip />
                    </Link>
                  </span>
                </td>
              </MovingRow>
            );
          })}
        </AnimatePresence>
      </tbody>
    </table>
  );
}

/** Edit first, Hide last (PRD §14.6); a hidden one only shows again. */
function RowMenu({
  product: p,
  onMerge,
}: {
  product: AdminProductRow;
  onMerge: () => void;
}) {
  const t = useT("admin.products");
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const label = t("menu", { name: p.title });
  const confirms = useProductConfirms(p.id, p.title);
  const [confirmDialog, confirm] = useConfirm();
  const visibility = (hide: boolean) => {
    setOpen(false);
    confirm(confirms.visibility(hide));
  };
  const item = (
    icon: typeof ViewIcon,
    text: string,
    go: () => void,
    red?: boolean,
  ) => (
    <button
      type="button"
      onClick={go}
      className={cn(MENU_ROW, red && "text-link")}
    >
      <Ripple />
      <Icon icon={icon} size={18} />
      {text}
    </button>
  );
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button variant="icon" aria-label={label} disabled={!hydrated} />
          }
        >
          <Icon icon={MoreHorizontalIcon} size={18} />
        </PopoverTrigger>
        <PopoverContent align="end" aria-label={label} className="w-52 gap-0">
          {p.status === "hidden" ? (
            item(ViewIcon, t("show"), () => visibility(false))
          ) : (
            <>
              <EditLink id={p.id} className={MENU_ROW} />
              {item(GitMergeIcon, t("mergeInto"), () => {
                setOpen(false);
                onMerge();
              })}
              {item(ViewOffSlashIcon, t("hide"), () => visibility(true), true)}
            </>
          )}
        </PopoverContent>
      </Popover>
      {confirmDialog}
    </span>
  );
}

export function EditLink({ id, className }: { id: string; className: string }) {
  const t = useT("admin.products");
  return (
    <Link href={`${productHref(id)}/edit`} className={className}>
      <Ripple />
      <Icon icon={PencilEdit02Icon} size={18} />
      {t("edit")}
    </Link>
  );
}

/** A phone row: photo, title, who sent it, the status and the chevron. */
function PhoneRow({ product: p }: { product: AdminProductRow }) {
  const t = useT("admin.products");
  const locale = useLocale() as Locale;
  const byLine = useByLine();
  const note = useStatusNote()(p);
  const on = useAutoOn();
  const right: ReactNode =
    p.status === "pending" ? null : (
      <span className="text-muted-foreground shrink-0 text-[13px]">
        {t("offerCount", { count: p.offerCount })}
      </span>
    );
  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <Link
        href={productHref(p.id)}
        className="focus-visible:ring-ring relative flex items-center gap-3 py-3 ps-4 pe-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Ripple />
        <Thumb src={p.image} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center justify-between gap-3">
            <b className="truncate text-sm font-semibold">{p.title}</b>
            {right}
          </span>
          <span className="flex items-center justify-between gap-3">
            <small className="text-muted-foreground truncate text-[13px]">
              <bdi>{byLine(p)}</bdi> · {formatDayMonth(p.createdAt, locale)}
            </small>
            <ProductBadge
              status={p.status}
              newColors={p.newColors}
              live={on && !!p.autoAt}
            />
          </span>
          <AutoTimer at={p.autoAt} />
          {note && (
            <small className="text-muted-foreground truncate text-xs">
              {note}
            </small>
          )}
        </span>
        <Icon
          icon={ArrowRight01Icon}
          size={18}
          flip
          className="text-faint shrink-0"
        />
      </Link>
    </MovingRow>
  );
}

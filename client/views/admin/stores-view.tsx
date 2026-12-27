"use client";

import { AnimatePresence } from "motion/react";
import {
  ArrowRight01Icon,
  LinkSquare02Icon,
  PauseIcon,
  PlayIcon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useRef, useState, type ReactNode } from "react";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import { StatusBadge } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { ADMIN_NAV } from "~/config/nav";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { api } from "~/lib/api-client";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import {
  useAdminStore,
  useAdminStores,
  useStoreAction,
} from "~/modules/admin/queries";
import {
  STORE_TABS,
  type AdminStore,
  type AdminStoreRow,
  type StoreTab,
} from "~/modules/admin/types";
import { Initials } from "~/modules/auth/components/initials";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { RowsSkeleton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  AdminHeading,
  BackLink,
  Cell,
  LoadError,
  Panel,
  PanelTabs,
  PhoneRow,
  Row,
  Table,
  TD,
  listState,
} from "./admin-parts";
import { HEAD, PANEL } from "./order-view";
import { ReasonDialog, useConfirm } from "./product-parts";
import { userHref } from "./users-view";

const params = {
  tab: parseAsStringLiteral(STORE_TABS).withDefault("all"),
  page: parseAsInteger.withDefault(1),
};
const PANEL_PHONE = "(max-width: 767.98px)";
const storeHref = (id: string) => `${ADMIN_NAV.stores.href}/${id}`;
const PRESETS = ["fake", "shipping", "listings"] as const;

function StoreStatus({ store }: { store: Pick<AdminStoreRow, "status"> }) {
  const t = useT("admin.stores");
  const on = store.status === "active";
  return (
    <StatusBadge tone={on ? "ok" : "danger"}>
      {t(on ? "active" : "suspended")}
    </StatusBadge>
  );
}

/** "Platform store" for Vendora, else the owner and the city. */
function useWho() {
  const t = useT("admin.stores");
  return (s: AdminStoreRow) =>
    s.isPlatform ? t("platform") : `${s.owner?.name ?? ""} · ${s.city}`;
}

function Rating({ store: s }: { store: AdminStoreRow }) {
  const t = useT("admin.stores");
  const locale = useLocale() as Locale;
  if (!s.rating.count) return t("noRatings");
  return (
    <>
      ★{" "}
      {formatNumber(s.rating.avg, locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}
    </>
  );
}

/**
 * Stores (10K, PRD §12.8, boards `AdminStores`, `MobileAdminStores`): every
 * store by status; each row opens the store, where it is suspended or made
 * active again.
 */
export function AdminStoresView() {
  const t = useT("admin.stores");
  const locale = useLocale() as Locale;
  const [{ tab, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminStores(tab, phone ? null : page, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  // The counts stay while another tab loads: the tabs never jump.
  const [counts, setCounts] = useState(meta?.counts);
  if (meta?.counts && meta.counts !== counts) setCounts(meta.counts);
  const panel = useRef<HTMLElement>(null);
  const state = listState({ ...query, count: rows.length });
  const who = useWho();

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={<AdminHeading title={t("title")} intro={t("intro")} />}
    >
      <Panel ref={panel} label={t("title")}>
        <PanelTabs
          value={tab}
          label={t("tabsLabel")}
          tabs={STORE_TABS.map((value) => ({
            value,
            label: t(`tabs.${value}`),
            count: counts?.[value],
          }))}
          onChange={(next: StoreTab) =>
            void setParams({ tab: next === "all" ? null : next, page: null })
          }
        />
        <Swap id={`${tab}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <LoadError
              icon={Store01Icon}
              onRetry={() => void query.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={Store01Icon}
              title={t("empty")}
              description={t("emptyText")}
            />
          )}
          {state === "ready" &&
            (phone ? (
              <ul className="flex flex-col">
                <AnimatePresence initial={false}>
                  {rows.map((s) => (
                    <PhoneRow
                      key={s.id}
                      href={storeHref(s.id)}
                      lead={<StoreLogo store={s} size={36} />}
                      title={s.name}
                      sub={who(s)}
                      end={
                        <small className="text-muted-foreground shrink-0 text-[13px]">
                          {t("sales", { count: s.salesCount })}
                        </small>
                      }
                      badge={<StoreStatus store={s} />}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <Table
                cols={[
                  [t("cols.store")],
                  [t("cols.rating"), "w-[120px]"],
                  [t("cols.status"), "w-[200px]"],
                  [t("cols.sales"), "w-[100px]"],
                  [t("cols.balance"), "w-[150px]"],
                ]}
              >
                {rows.map((s) => (
                  <Row
                    key={s.id}
                    href={storeHref(s.id)}
                    label={t("open", { name: s.name })}
                  >
                    <td className={cn(TD, "ps-5")}>
                      <span className="flex min-w-0 items-center gap-2.5">
                        <StoreLogo store={s} size={32} />
                        <span className="min-w-0">
                          <Cell bold main={s.name} sub={who(s)} />
                        </span>
                      </span>
                    </td>
                    <td className={TD}>
                      <Cell
                        main={<Rating store={s} />}
                        sub={
                          s.rating.count > 0 &&
                          t("ratings", { count: s.rating.count })
                        }
                      />
                    </td>
                    <td className={TD}>
                      <span className="flex min-w-0 flex-col items-start gap-1">
                        <StoreStatus store={s} />
                        {s.reason && (
                          <small className="text-muted-foreground max-w-full truncate text-[13px]">
                            {s.reason}
                          </small>
                        )}
                      </span>
                    </td>
                    <td className={cn(TD, "text-end text-sm")}>
                      <AnimatedNumber value={s.salesCount} />
                    </td>
                    <td className={cn(TD, "text-end")}>
                      {s.balance ? (
                        <span className="flex flex-col items-end">
                          <AnimatedNumber
                            value={s.balance.available}
                            money
                            className="font-price text-sm font-bold"
                          />
                          <small className="text-muted-foreground text-[13px]">
                            {t("pending", {
                              amount: formatMoney(s.balance.pending, locale),
                            })}
                          </small>
                        </span>
                      ) : (
                        <span className="text-faint text-sm">—</span>
                      )}
                    </td>
                  </Row>
                ))}
              </Table>
            ))}
        </Swap>
        {state === "ready" && meta && (
          <>
            <PanelPager
              page={meta.page}
              limit={meta.limit}
              total={meta.total}
              onPage={(next) => {
                void setParams({ page: next === 1 ? null : next });
                scrollToTop(panel.current);
              }}
            />
            {phone && (
              <LoadingMore
                more={query.hasNextPage}
                busy={query.isFetching}
                onMore={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
      </Panel>
    </PanelPage>
  );
}

/**
 * One store (10K): its numbers, owner and balance, the storefront link, and
 * Suspend (with the reason its owner reads) or Activate, each with Undo.
 * Vendora can't be suspended.
 */
export function AdminStoreView({ id }: { id: string }) {
  const t = useT("admin.stores");
  const query = useAdminStore(id);
  const { data: s, isPending, isError } = query;
  const state = isPending ? "loading" : isError ? "error" : "ready";
  const who = useWho();
  return (
    <PanelPage
      title={s?.name ?? t("one")}
      back={ADMIN_NAV.stores.href}
      heading={
        <div className="max-md:hidden">
          <BackLink href={ADMIN_NAV.stores.href}>{t("all")}</BackLink>
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <StoreSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={Store01Icon}
            title={t("loadFailedOne")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "ready" && s && (
          <div className="flex flex-col md:mt-2 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5">
            <div className="flex min-w-0 flex-col md:gap-5">
              <section
                aria-label={s.name}
                className={cn(
                  PANEL,
                  "flex items-center gap-3.5 p-4 max-md:border-t-0 md:p-5",
                )}
              >
                <StoreLogo store={s} size={56} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <h1 className="font-display truncate text-lg font-bold md:text-[22px]">
                    {s.name}
                  </h1>
                  <small className="text-muted-foreground truncate text-[13px]">
                    {who(s)}
                  </small>
                </span>
                <StoreStatus store={s} />
              </section>
              <Numbers store={s} />
              <section aria-label={t("contact")} className={PANEL}>
                <h2 className={HEAD}>{t("contact")}</h2>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2.5 px-4 pb-4 text-sm md:p-5">
                  <dt className="text-muted-foreground">{t("email")}</dt>
                  <dd dir="ltr" className="truncate text-end md:text-start">
                    {s.contact.email}
                  </dd>
                  <dt className="text-muted-foreground">{t("phone")}</dt>
                  <dd dir="ltr" className="text-end md:text-start">
                    {s.contact.phone}
                  </dd>
                </dl>
              </section>
            </div>
            <aside className="md:below-header-6 flex flex-col md:sticky md:gap-4">
              <StatusPanel store={s} />
              {s.balance && (
                <section aria-label={t("balance")} className={PANEL}>
                  <h2 className={HEAD}>{t("balance")}</h2>
                  <div className="flex flex-col gap-1 px-4 pb-4 md:p-5">
                    <AnimatedNumber
                      value={s.balance.available}
                      money
                      className="font-price text-[22px] font-extrabold"
                    />
                    <small className="text-muted-foreground text-[13px]">
                      {t.rich("pendingRich", {
                        n: () => (
                          <AnimatedNumber value={s.balance!.pending} money />
                        ),
                      })}
                    </small>
                  </div>
                </section>
              )}
              {s.owner && (
                <section aria-label={t("owner")} className={PANEL}>
                  <h2 className={HEAD}>{t("owner")}</h2>
                  <LinkRow href={userHref(s.owner.id)}>
                    <Initials
                      name={s.owner.name}
                      src={s.owner.avatarUrl}
                      className="size-10 text-xs"
                    />
                    <b className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {s.owner.name}
                    </b>
                  </LinkRow>
                </section>
              )}
            </aside>
          </div>
        )}
      </Swap>
    </PanelPage>
  );
}

function LinkRow({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="hover:bg-muted/60 focus-visible:ring-ring relative flex items-center gap-3 px-4 pb-4 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset md:p-5"
    >
      <Ripple />
      {children}
      <Icon
        icon={ArrowRight01Icon}
        size={18}
        flip
        className="text-faint shrink-0"
      />
    </Link>
  );
}

function Numbers({ store: s }: { store: AdminStore }) {
  const t = useT("admin.stores");
  const tiles: [string, ReactNode][] = [
    [t("cols.sales"), <AnimatedNumber key="s" value={s.salesCount} />],
    [t("cols.rating"), <Rating key="r" store={s} />],
    [t("products"), <AnimatedNumber key="p" value={s.productCount} />],
    [t("offers"), <AnimatedNumber key="o" value={s.offerCount} />],
  ];
  return (
    <section
      aria-label={t("numbers")}
      className={cn(PANEL, "grid grid-cols-2 md:grid-cols-4")}
    >
      {tiles.map(([label, value], i) => (
        <div
          key={label}
          className={cn(
            "border-border flex flex-col gap-1 p-4 md:px-5",
            i % 2 === 1 && "max-md:border-s",
            i > 1 && "max-md:border-t",
            i > 0 && "md:border-s",
          )}
        >
          <span className="text-muted-foreground text-[13px]">{label}</span>
          <strong className="text-lg font-extrabold">{value}</strong>
        </div>
      ))}
    </section>
  );
}

function StatusPanel({ store: s }: { store: AdminStore }) {
  const t = useT("admin.stores");
  const action = useStoreAction(s.id);
  const [dialog, confirm] = useConfirm();
  const [suspending, setSuspending] = useState(false);
  const on = s.status === "active";
  const path = `/admin/stores/${s.id}`;
  return (
    <section aria-label={t("status")} className={PANEL}>
      <h2 className={HEAD}>{t("status")}</h2>
      <div className="flex flex-col gap-3 px-4 pb-4 md:p-5">
        <p className="text-muted-foreground text-[13px] leading-[1.45]">
          {s.isPlatform
            ? t("platformNote")
            : on
              ? t("activeNote")
              : t("suspendedNote", { reason: s.reason ?? "" })}
        </p>
        <div className="flex flex-wrap gap-2 md:grid md:grid-cols-2">
          {!s.isPlatform &&
            (on ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<Icon icon={PauseIcon} />}
                onClick={() => setSuspending(true)}
              >
                {t("suspend")}
              </Button>
            ) : (
              <Button
                size="sm"
                icon={<Icon icon={PlayIcon} />}
                onClick={() =>
                  confirm({
                    title: t("activateTitle", { name: s.name }),
                    text: t("activateText"),
                    ok: t("activate"),
                    run: () => action.mutateAsync({ status: "active" }),
                    done: t("activatedToast", { name: s.name }),
                    undo: () =>
                      api.patch<void>(path, {
                        status: "suspended",
                        reason: s.reason ?? "",
                      }),
                  })
                }
              >
                {t("activate")}
              </Button>
            ))}
          <Button
            variant="secondary"
            size="sm"
            icon={<Icon icon={LinkSquare02Icon} />}
            nativeButton={false}
            render={<Link href={`/stores/${s.slug}`} />}
          >
            {t("view")}
          </Button>
        </div>
      </div>
      <ReasonDialog
        open={suspending}
        onClose={() => setSuspending(false)}
        title={t("suspendTitle", { name: s.name })}
        text={t("suspendText")}
        presets={PRESETS.map((key) => t(`presets.${key}`))}
        ok={t("suspend")}
        run={(reason) => action.mutateAsync({ status: "suspended", reason })}
        done={t("suspendedToast", { name: s.name })}
        undo={() => api.patch<void>(path, { status: "active" })}
      />
      {dialog}
    </section>
  );
}

function StoreSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col md:mt-2 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-5"
    >
      <div className="flex flex-col md:gap-5">
        <div
          className={cn(
            PANEL,
            "flex items-center gap-3.5 p-4 max-md:border-t-0 md:p-5",
          )}
        >
          <Skeleton className="size-14 rounded-2xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
        <div className={cn(PANEL, "grid grid-cols-2 gap-4 p-4 md:grid-cols-4")}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-14" />
              <Skeleton className="h-5 w-10" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col md:gap-4">
        {[0, 1].map((i) => (
          <div key={i} className={cn(PANEL, "flex flex-col gap-3 p-4 md:p-5")}>
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-8 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

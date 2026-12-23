"use client";

import { PackageIcon, Search01Icon } from "@hugeicons/core-free-icons";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { EmptyState } from "~/components/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatMoney } from "~/lib/money";
import { toAsciiDigits } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useAccountSummary } from "~/modules/account/queries";
import { useErrorText } from "~/modules/auth/use-error-text";
import { OrderCard } from "~/modules/orders/components/order-card";
import {
  useCancelOrder,
  useMyOrders,
  useRetryPayment,
} from "~/modules/orders/queries";
import {
  ORDER_TABS,
  type OrderCard as Order,
  type OrderTab,
} from "~/modules/orders/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Spinner } from "~/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "~/ui/tabs";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const params = {
  tab: parseAsStringLiteral(ORDER_TABS).withDefault("active"),
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
/** The panel's own breakpoint: its sidebar and pager start at `md`. */
const PANEL_PHONE = "(max-width: 767.98px)";
const EXAMPLE = "VD-26-000123";
const SEARCH_MS = 300;

/**
 * The Orders page (PRD §12.6, boards `AccountOrders`, `MobileAccountOrders`
 * and their `…Empty`): tabs with counts, search by number, the order cards;
 * desktop pages by 20, phones load more on scroll.
 */
export function OrdersView() {
  const t = useT();
  const [{ tab, q, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useMyOrders(tab, q, phone ? null : page, phone !== null);
  const { data, isPending, isError, isFetching } = query;
  const summary = useAccountSummary().data?.orders;
  const meta = data?.pages[0]?.meta;
  const counts =
    meta?.counts ??
    (summary && {
      active: summary.inProgress,
      unpaid: summary.unpaid,
      delivered: summary.delivered,
      cancelled: summary.cancelled,
    });
  const orders = data?.pages.flatMap((p) => p.data) ?? [];
  const panel = useRef<HTMLElement>(null);
  const [cancelling, setCancelling] = useState<Order | null>(null);

  const state = isError
    ? "error"
    : isPending
      ? "loading"
      : orders.length
        ? "ready"
        : "empty";
  const setPage = (next: number) => {
    void setParams({ page: next === 1 ? null : next });
    scrollToTop(panel.current);
  };

  return (
    <PanelPage title={t("shell.orders")}>
      <section
        ref={panel}
        aria-label={t("shell.orders")}
        className="bg-background md:border-border md:mt-5 md:rounded-2xl md:border"
      >
        <Tabs
          value={tab}
          onValueChange={(value: OrderTab) =>
            void setParams({ tab: value, page: null })
          }
        >
          <div className="border-border flex items-stretch border-b px-2 md:gap-1 md:px-3">
            <TabsList className="flex flex-1 items-stretch md:flex-none md:gap-1">
              {ORDER_TABS.map((value) => (
                <OrderTabButton
                  key={value}
                  value={value}
                  count={counts?.[value]}
                />
              ))}
            </TabsList>
            <Search
              q={q}
              busy={!!q && isPending && isFetching}
              onSearch={(next) =>
                void setParams({ q: next || null, page: null })
              }
              className="ms-auto self-center max-md:hidden"
            />
          </div>
        </Tabs>
        <Search
          q={q}
          busy={!!q && isPending && isFetching}
          onSearch={(next) => void setParams({ q: next || null, page: null })}
          className="mx-4 my-3 md:hidden"
        />

        <Swap id={`${tab}-${state}`}>
          {state === "loading" && (
            <div className="flex flex-col md:gap-3 md:p-5">
              {Array.from({ length: counts?.[tab] === 1 ? 1 : 2 }, (_, i) => (
                <OrderSkeleton key={i} />
              ))}
            </div>
          )}
          {state === "error" && (
            <EmptyState
              icon={PackageIcon}
              title={t("account.orders.loadFailed")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => void query.refetch()}
                >
                  {t("account.orders.retry")}
                </Button>
              }
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={PackageIcon}
              title={
                q
                  ? t("account.orders.noMatch", { q })
                  : t(`account.orders.empty.${tab}`)
              }
              description={
                q
                  ? t("account.orders.noMatchText", { example: EXAMPLE })
                  : t("account.orders.emptyText")
              }
              action={
                !q &&
                !!counts &&
                Object.values(counts).every((n) => n === 0) && (
                  <Link href="/products" className={buttonVariants()}>
                    <Ripple />
                    {t("account.orders.shop")}
                  </Link>
                )
              }
            />
          )}
          {state === "ready" && (
            <div className="flex flex-col md:gap-3 md:p-5">
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  actions={
                    <UnpaidActions
                      order={order}
                      onCancel={() => setCancelling(order)}
                    />
                  }
                />
              ))}
            </div>
          )}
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
      <CancelDialog order={cancelling} onClose={() => setCancelling(null)} />
    </PanelPage>
  );
}

function OrderTabButton({
  value,
  count,
}: {
  value: OrderTab;
  /** Missing while loading: a skeleton pill. */
  count: number | undefined;
}) {
  const t = useT("account.orders.tabs");
  const hydrated = useHydrated();
  return (
    <TabsTrigger
      value={value}
      disabled={!hydrated}
      className="group text-muted-foreground hover:text-foreground data-active:text-foreground after:bg-brand focus-visible:ring-ring relative flex h-12 min-w-0 flex-1 items-center justify-center gap-[5px] rounded-sm px-1 text-[13px] font-medium whitespace-nowrap transition-colors duration-200 outline-none after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:scale-x-0 after:rounded-full after:transition-transform after:duration-300 focus-visible:ring-2 data-active:after:scale-x-100 motion-reduce:after:transition-none md:h-[52px] md:flex-none md:gap-2 md:px-3 md:text-sm md:after:inset-x-3"
    >
      <span className="truncate">
        {value === "active" ? (
          <>
            <span className="md:hidden">{t("activeShort")}</span>
            <span className="max-md:hidden">{t("active")}</span>
          </>
        ) : (
          t(value)
        )}
      </span>
      {count === undefined ? (
        <span className="skeleton size-[18px] shrink-0 rounded-full md:size-5" />
      ) : (
        <AnimatedNumber
          value={count}
          className="pill-center bg-muted text-badge-text h-[18px] min-w-[18px] rounded-full px-[5px] text-[11px] font-bold md:h-5 md:min-w-5 md:px-1.5"
        />
      )}
    </TabsTrigger>
  );
}

/** A panel list's search: the URL follows the typing after a short
 * pause. Orders search by number (`label` is theirs by default). */
export function Search({
  q,
  busy,
  onSearch,
  label,
  className,
}: {
  q: string;
  busy: boolean;
  onSearch: (q: string) => void;
  label?: string;
  className?: string;
}) {
  const t = useT("account.orders");
  label ??= t("search");
  const [text, setText] = useState(q);
  const [typed, setTyped] = useState(q);
  // Back, Forward or the other field changed it.
  if (q !== typed) {
    setTyped(q);
    setText(q);
  }
  useEffect(() => {
    const next = toAsciiDigits(text).trim();
    if (next === typed) return;
    const timer = setTimeout(() => {
      setTyped(next);
      onSearch(next);
    }, SEARCH_MS);
    return () => clearTimeout(timer);
  }, [text, typed, onSearch]);
  return (
    <label
      className={`border-input text-faint focus-within:border-foreground focus-within:ring-foreground/8 flex h-11 items-center gap-2 rounded-[10px] border px-3 transition-[border-color,box-shadow] duration-200 focus-within:ring-3 md:h-10 md:w-[260px] ${className}`}
    >
      {busy ? <Spinner size={18} /> : <Icon icon={Search01Icon} size={18} />}
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="text-foreground placeholder:text-faint min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
      />
    </label>
  );
}

function UnpaidActions({
  order,
  onCancel,
}: {
  order: Order;
  onCancel: () => void;
}) {
  const t = useT("account.orders");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const retry = useRetryPayment();
  return (
    <div className="flex flex-wrap gap-2.5 px-4 pb-4 md:px-5">
      <Button
        loading={retry.isPending || retry.data?.paymentUrl !== undefined}
        className="max-md:flex-1"
        onClick={() =>
          retry.mutate(order.id, {
            onSuccess: ({ paymentUrl, order: now }) => {
              if (paymentUrl) return;
              toast.info(
                t(
                  now.status === "paid"
                    ? "paidAlready"
                    : now.paymentStatus === "processing"
                      ? "processing"
                      : "over",
                ),
              );
            },
            onError: (error) =>
              toast.error(errorText(error), { duration: TOAST_MS.error }),
          })
        }
      >
        {t("pay", { amount: formatMoney(order.total, locale) })}
      </Button>
      <Button variant="secondary" className="max-md:flex-1" onClick={onCancel}>
        {t("cancel")}
      </Button>
    </div>
  );
}

function CancelDialog({
  order,
  onClose,
}: {
  order: Order | null;
  onClose: () => void;
}) {
  const t = useT("account.orders");
  const errorText = useErrorText();
  const cancel = useCancelOrder();
  // The words stay while it closes.
  const [shown, setShown] = useState(order);
  if (order && order !== shown) setShown(order);
  return (
    <ResponsiveDialog
      open={order !== null}
      onOpenChange={(o) => !o && onClose()}
    >
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("cancelTitle")} />
        <ResponsiveDialogBody>
          <p className="text-muted-foreground text-sm leading-[1.55]">
            {t("cancelText", { number: shown?.number ?? "" })}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter confirm>
          <Button
            loading={cancel.isPending}
            onClick={() =>
              shown &&
              cancel.mutate(shown.id, {
                onSuccess: () => {
                  onClose();
                  toast.success(t("cancelled"));
                },
                onError: (error) =>
                  toast.error(errorText(error), { duration: TOAST_MS.error }),
              })
            }
          >
            {t("cancel")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("keep")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function OrderSkeleton() {
  return (
    <div
      aria-hidden
      className="bg-background max-md:border-muted md:border-border max-md:border-t-8 md:rounded-2xl md:border"
    >
      {/* Head, as `OrderCard`: status, number, date, total and Details. */}
      <div className="md:border-border grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 px-4 pt-3.5 pb-2.5 md:flex md:gap-3 md:border-b md:px-5 md:py-4">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="col-start-2 row-start-1 h-4 w-14 justify-self-end md:order-last" />
        <Skeleton className="mt-1 h-4 w-36 md:mt-0" />
        <Skeleton className="font-price mt-1 h-4 w-16 justify-self-end md:order-4 md:ms-auto md:mt-0 md:h-5" />
        <Skeleton className="col-span-2 h-3 w-24 md:order-3" />
      </div>
      {/* A line per shipment and the payment line, then the items. */}
      <div className="flex flex-col gap-3 px-4 pb-3.5 md:flex-row md:items-center md:gap-4 md:px-5 md:py-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          {["w-60", "w-36"].map((w) => (
            <span key={w} className="flex items-center gap-2">
              <Skeleton className="size-[18px] rounded-md" />
              <Skeleton className={cn("h-3.5 max-w-full", w)} />
            </span>
          ))}
        </div>
        <div className="flex shrink-0 gap-2">
          {[0, 1].map((i) => (
            <span
              key={i}
              className="border-border grid size-14 place-items-center rounded-xl border md:size-16"
            >
              <Skeleton className="size-9 rounded-lg md:size-10" />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

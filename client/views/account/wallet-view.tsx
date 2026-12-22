"use client";

import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  Invoice01Icon,
  MoneyAdd01Icon,
  MoneyReceive01Icon,
  MoneySend01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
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
import { BusyMark } from "~/components/busy-mark";
import { EmptyState } from "~/components/empty-state";
import { LogoMark } from "~/components/logo";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDate } from "~/lib/dates";
import { formatMoney, isMoneyText, parseMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  useDeposit,
  useTransactions,
  useVerifyDeposit,
  useWallet,
} from "~/modules/wallet/queries";
import {
  TRANSACTION_PERIODS,
  TRANSACTION_TYPES,
  type Transaction,
} from "~/modules/wallet/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/ui/tooltip";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const params = {
  type: parseAsStringLiteral(TRANSACTION_TYPES).withDefault("all"),
  period: parseAsStringLiteral(TRANSACTION_PERIODS).withDefault("30d"),
  page: parseAsInteger.withDefault(1),
  /** Back from the payment page (PRD §4.10). */
  deposit: parseAsString,
  redirect_status: parseAsString,
};
/** The panel's own breakpoint: its sidebar and pager start at `md`. */
const PANEL_PHONE = "(max-width: 767.98px)";
/** $1–$10,000 at a time, in cents. */
const MIN = 100;
const MAX = 1_000_000;
const QUICK = [1000, 2500, 5000, 10_000, 25_000];

const PANEL = "bg-background md:border-border min-w-0 md:rounded-2xl md:border";
const PANEL_TITLE =
  "flex items-center px-4 pt-4 pb-3 text-[17px] font-bold md:min-h-[60px] md:border-b md:border-border md:px-5 md:py-0";

/**
 * The Wallet page (PRD §12.6, boards `AccountWallet`, `MobileAccountWallet`
 * and their `…Empty`): the balance, the last 30 days, Top up, and the
 * transactions; desktop pages by 20, phones load more on scroll.
 */
export function WalletView() {
  const t = useT();
  const [query, setParams] = useQueryStates(params);
  const added = useReturn(
    query.deposit,
    query.redirect_status,
    () => void setParams({ deposit: null, redirect_status: null }),
  );
  return (
    <PanelPage title={t("shell.wallet")}>
      <div className="grid gap-0 md:mt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:gap-5">
        <div className="flex min-w-0 flex-col gap-3 px-4 pt-3 pb-1 md:gap-4 md:p-0">
          <BalanceCard />
          <Last30Days />
        </div>
        <TopUp added={added} />
      </div>
      <Transactions />
    </PanelPage>
  );
}

/** Handles the return from the payment page: asks until the top-up is
 * paid, then says so once. `added`: the amount just added. */
function useReturn(
  id: string | null,
  status: string | null,
  done: () => void,
): number | null {
  const t = useT("account.wallet");
  const failed = status === "failed";
  const { deposit, gaveUp } = useVerifyDeposit(failed ? null : id);
  const locale = useLocale() as Locale;
  const [added, setAdded] = useState<number | null>(null);
  const paid = deposit?.status === "paid";
  // Stays after the address is cleaned up.
  if (paid && added !== deposit.amount) setAdded(deposit.amount);
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!id || handled.current === id) return;
    if (failed) {
      toast.error(t("failed"), { duration: TOAST_MS.error });
    } else if (paid) {
      toast.success(
        t("added", { amount: formatMoney(deposit.amount, locale) }),
      );
    } else if (gaveUp) {
      toast.info(t("waiting"));
    } else return;
    handled.current = id;
    done();
  }, [id, failed, paid, gaveUp, deposit, locale, t, done]);
  return added;
}

function BalanceCard() {
  const t = useT("account.wallet");
  const balance = useWallet().data?.balance ?? 0;
  return (
    <section
      aria-label={t("available")}
      className="bg-foreground text-background flex flex-col justify-between gap-5 rounded-2xl p-[18px] md:flex-1 md:px-[22px] md:pt-[22px] md:pb-5"
    >
      <div className="text-faint flex items-center justify-between gap-3 text-sm font-medium">
        <span className="flex items-center gap-2">
          <Icon icon={Wallet01Icon} size={18} />
          {t("available")}
        </span>
        <LogoMark size={28} />
      </div>
      <p className="flex flex-col gap-2">
        <strong className="font-price text-[30px] leading-none font-extrabold md:text-[34px] ltr:tracking-[-0.02em]">
          <AnimatedNumber value={balance} money />
        </strong>
        <span className="text-faint text-[13px]">{t("cardText")}</span>
      </p>
      <span className="text-faint text-[13px]">{t("noWithdrawals")}</span>
    </section>
  );
}

function Last30Days() {
  const t = useT("account.wallet");
  const sums = useWallet().data?.last30Days;
  const cells = [
    ["toppedUp", sums?.toppedUp],
    ["spent", sums?.spent],
    ["refunded", sums?.refunded],
  ] as const;
  return (
    <section
      aria-label={t("last30")}
      className="border-border rounded-2xl border px-4 py-3.5 md:px-[18px] md:py-4"
    >
      <h2 className="text-muted-foreground mb-2.5 text-[13px] font-semibold">
        {t("last30")}
      </h2>
      <dl className="grid grid-cols-3">
        {cells.map(([key, value], i) => (
          <div
            key={key}
            className={cn(
              "flex min-w-0 flex-col gap-1 px-3",
              i === 0 ? "ps-0" : "border-border border-s",
            )}
          >
            <dt className="text-muted-foreground text-[13px]">{t(key)}</dt>
            <dd className="text-[15px] font-extrabold md:text-[17px]">
              <AnimatedNumber value={value ?? 0} money />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function TopUp({ added }: { added: number | null }) {
  const t = useT("account.wallet");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const deposit = useDeposit();
  const [text, setText] = useState("");
  const cents = parseMoney(text);
  const error =
    text === "" || cents === null
      ? null
      : cents < MIN
        ? t("tooLow", { min: formatMoney(MIN, locale) })
        : cents > MAX
          ? t("tooHigh", { max: formatMoney(MAX, locale) })
          : null;
  const ready = cents !== null && !error;
  const busy = deposit.isPending || deposit.isSuccess;
  const send = () =>
    ready &&
    !busy &&
    deposit.mutate(cents, {
      onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
    });
  const button = (
    <Button
      size="lg"
      className="w-full"
      disabled={!ready}
      loading={busy}
      onClick={send}
    >
      {ready
        ? t("topUpAmount", { amount: formatMoney(cents, locale) })
        : t("topUp")}
    </Button>
  );
  return (
    <section aria-labelledby="top-up" className={PANEL}>
      <h2 id="top-up" className={PANEL_TITLE}>
        {t("topUp")}
      </h2>
      <form
        className="flex flex-col gap-3.5 px-4 pb-5 md:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="top-up-amount" className="text-sm font-semibold">
            {t("amount")}
          </label>
          <span
            className={cn(
              "border-input focus-within:border-foreground focus-within:ring-foreground/8 flex h-12 items-center gap-1.5 rounded-xl border px-3.5 transition-[border-color,box-shadow] duration-200 focus-within:ring-3",
              error && "border-danger focus-within:border-danger",
            )}
          >
            <span
              aria-hidden
              className="font-price text-faint text-[17px] font-semibold"
            >
              $
            </span>
            <input
              id="top-up-amount"
              inputMode="decimal"
              autoComplete="off"
              value={text}
              placeholder={formatNumber(0, locale, {
                minimumFractionDigits: 2,
              })}
              aria-invalid={!!error}
              aria-describedby={error ? "top-up-error" : undefined}
              onChange={(e) =>
                isMoneyText(e.target.value) && setText(e.target.value)
              }
              className="font-price placeholder:text-faint min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none"
            />
          </span>
          {error && (
            <span
              id="top-up-error"
              className="text-danger flex items-center gap-1.5 text-[13px]"
            >
              <Icon icon={Alert02Icon} size={14} />
              {error}
            </span>
          )}
        </div>
        <div
          role="group"
          aria-label={t("quick")}
          className="grid grid-cols-5 gap-1.5 md:gap-2"
        >
          {QUICK.map((value) => {
            const on = cents === value;
            return (
              <Button
                key={value}
                type="button"
                variant="option"
                aria-pressed={on}
                onClick={() => setText(String(value / 100))}
                className="font-price aria-pressed:bg-foreground aria-pressed:text-background h-10 rounded-full px-0 text-sm font-semibold"
              >
                {formatMoney(value, locale, {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </Button>
            );
          })}
        </div>
        {ready ? (
          button
        ) : (
          <Tooltip>
            <TooltipTrigger render={button} />
            <TooltipContent>
              {t("limits", {
                min: formatMoney(MIN, locale),
                max: formatMoney(MAX, locale),
              })}
            </TooltipContent>
          </Tooltip>
        )}
        {added !== null && (
          <p
            role="status"
            className="bg-ok/10 text-ok flex items-center gap-2 rounded-xl px-3.5 py-3 text-[13px] font-medium md:text-sm"
          >
            <Icon icon={CheckmarkCircle02Icon} size={18} />
            {t("added", { amount: formatMoney(added, locale) })}
          </p>
        )}
        <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-[1.45]">
          <Icon
            icon={InformationCircleIcon}
            size={16}
            className="text-faint mt-px flex-none"
          />
          {t("note", {
            min: formatMoney(MIN, locale),
            max: formatMoney(MAX, locale),
          })}
        </p>
      </form>
    </section>
  );
}

function Transactions() {
  const t = useT("account.wallet");
  const [{ type, period, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useTransactions(
    type,
    period,
    phone ? null : page,
    phone !== null,
  );
  const { data, isPending, isError, isFetching, isPlaceholderData } = query;
  const rows = data?.pages.flatMap((p) => p.data) ?? [];
  const meta = data?.pages[0]?.meta;
  const panel = useRef<HTMLElement>(null);
  // The filter of the rows on screen: the old ones stay while new ones load.
  const key = `${type}-${period}-${phone ? "" : page}`;
  const [shown, setShown] = useState(key);
  if (data && !isPlaceholderData && shown !== key) setShown(key);
  const wallet = useWallet().data;
  const hasAny =
    !!wallet &&
    (wallet.balance > 0 || Object.values(wallet.last30Days).some((n) => n > 0));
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

  return (
    <section
      ref={panel}
      aria-labelledby="transactions"
      className={cn(PANEL, "max-md:border-muted max-md:border-t-8 md:mt-5")}
    >
      <h2 id="transactions" className={cn(PANEL_TITLE, "gap-2")}>
        {t("transactions")}
        <BusyMark on={isPlaceholderData && isFetching} />
      </h2>
      <div className="md:border-border flex flex-wrap items-center justify-between gap-3 px-4 pb-3 md:border-b md:px-5 md:py-3.5">
        <div
          role="group"
          aria-label={t("type")}
          className="bg-muted grid grid-cols-4 gap-0.5 rounded-[10px] p-[3px] max-md:w-full md:inline-grid"
        >
          {TRANSACTION_TYPES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={type === value}
              onClick={() => void setParams({ type: value, page: null })}
              className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-1 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)] md:h-8 md:px-3"
            >
              {t(`types.${value}`)}
            </button>
          ))}
        </div>
        <ResponsiveSelect
          size="sm"
          label={t("period")}
          value={period}
          onValueChange={(value) =>
            void setParams({
              period: value as (typeof TRANSACTION_PERIODS)[number],
              page: null,
            })
          }
          options={TRANSACTION_PERIODS.map((value) => ({
            value,
            label: t(`periods.${value}`),
          }))}
          className="w-auto max-md:w-full md:min-w-[160px]"
        />
      </div>

      <Swap id={`${shown}-${state}`}>
        {state === "loading" &&
          (hasAny ? <TransactionsSkeleton /> : <div className="h-40" />)}
        {state === "error" && (
          <EmptyState
            icon={Invoice01Icon}
            title={t("loadFailed")}
            action={
              <Button variant="secondary" onClick={() => void query.refetch()}>
                {t("retry")}
              </Button>
            }
          />
        )}
        {state === "empty" && (
          <EmptyState
            icon={Invoice01Icon}
            title={t(meta?.empty ? "empty" : "noMatch")}
            description={t(meta?.empty ? "emptyText" : "noMatchText")}
          />
        )}
        {state === "ready" &&
          (phone ? (
            <ul>
              {rows.map((row, i) => (
                <TransactionRow key={row.id} row={row} first={i === 0} />
              ))}
            </ul>
          ) : (
            <TransactionTable rows={rows} />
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
              onMore={() => void query.fetchNextPage({ cancelRefetch: false })}
            />
          )}
        </>
      )}
    </section>
  );
}

/** What a row says: its title, its line and its icon. */
function useDescribe() {
  const t = useT("account.wallet.kinds");
  return ({ kind, order, shipment }: Transaction) => {
    const number = order?.number ?? "";
    switch (kind) {
      case "deposit":
        return {
          icon: MoneyAdd01Icon,
          title: t("deposit"),
          sub: t("depositSub"),
        };
      case "order_payment":
        return {
          icon: MoneySend01Icon,
          title: t("payment", { number }),
          sub: t("paymentSub"),
        };
      case "order_refund":
        return {
          icon: MoneyReceive01Icon,
          title: t("refund", { number }),
          sub: t(shipment ? "refundShipment" : "refundLate"),
        };
      default:
        return { icon: Wallet01Icon, title: t("other"), sub: t("otherSub") };
    }
  };
}

function Amount({ row }: { row: Transaction }) {
  const locale = useLocale() as Locale;
  const plus = row.amount > 0;
  return (
    <span
      dir="ltr"
      className={cn("font-bold whitespace-nowrap", plus && "text-ok")}
    >
      {plus ? "+" : "−"}
      {formatMoney(Math.abs(row.amount), locale)}
    </span>
  );
}

function KindIcon({
  row,
  className,
}: {
  row: Transaction;
  className?: string;
}) {
  const { icon } = useDescribe()(row);
  return (
    <span
      aria-hidden
      className={cn(
        "grid flex-none place-items-center rounded-full",
        row.amount > 0 ? "bg-ok/10 text-ok" : "bg-muted text-foreground",
        className,
      )}
    >
      <Icon icon={icon} size={18} />
    </span>
  );
}

function TransactionTable({ rows }: { rows: Transaction[] }) {
  const t = useT("account.wallet");
  const locale = useLocale() as Locale;
  const describe = useDescribe();
  const head =
    "bg-muted/50 border-border h-11 border-b px-5 text-[13px] font-semibold text-muted-foreground";
  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          <th scope="col" className={cn(head, "w-[44%] text-start")}>
            {t("description")}
          </th>
          <th scope="col" className={cn(head, "w-[20%] text-start")}>
            {t("date")}
          </th>
          <th scope="col" className={cn(head, "w-[18%] text-end")}>
            {t("amountCol")}
          </th>
          <th scope="col" className={cn(head, "w-[18%] text-end")}>
            {t("balance")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const { title, sub } = describe(row);
          const cell =
            "border-border h-16 border-b px-5 text-badge-text transition-colors duration-200 group-last:border-b-0 group-hover:bg-muted/50";
          return (
            <tr key={row.id} className="group">
              <td className={cell}>
                <span className="flex min-w-0 items-center gap-3">
                  <KindIcon row={row} className="size-9" />
                  <span className="min-w-0">
                    <b className="text-foreground block truncate font-medium">
                      {title}
                    </b>
                    <small className="text-muted-foreground mt-0.5 block truncate text-[13px]">
                      {sub}
                    </small>
                  </span>
                </span>
              </td>
              <td className={cell}>{formatDate(row.at, locale)}</td>
              <td className={cn(cell, "text-end")}>
                <Amount row={row} />
              </td>
              <td className={cn(cell, "text-end")}>
                {formatMoney(row.balance, locale)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TransactionRow({ row, first }: { row: Transaction; first: boolean }) {
  const locale = useLocale() as Locale;
  const { title, sub } = useDescribe()(row);
  return (
    <li
      className={cn(
        "border-border grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3",
        !first && "border-t",
      )}
    >
      <KindIcon row={row} className="size-10" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="truncate text-sm font-medium">{title}</b>
        <small className="text-muted-foreground truncate text-xs">
          {sub} · {formatDate(row.at, locale)}
        </small>
      </span>
      <span className="flex flex-col items-end gap-0.5 text-sm">
        <Amount row={row} />
        <small className="text-faint text-xs">
          {formatMoney(row.balance, locale)}
        </small>
      </span>
    </li>
  );
}

function TransactionsSkeleton() {
  return (
    <div aria-hidden className="flex flex-col">
      {Array.from({ length: 4 }, (_, i) => (
        <div
          key={i}
          className="border-border flex items-center gap-3 px-4 py-3 not-first:border-t md:h-16 md:px-5 md:py-0"
        >
          <Skeleton className="size-10 rounded-full md:size-9" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

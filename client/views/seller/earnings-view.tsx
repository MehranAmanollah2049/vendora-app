"use client";

import {
  BankIcon,
  Coins01Icon,
  InformationCircleIcon,
  Invoice01Icon,
  MoneyReceive01Icon,
  MoneySend01Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { LoadingNumber } from "~/components/loading-number";
import { LogoMark } from "~/components/logo";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { ApiError } from "~/lib/api-client";
import { formatDate } from "~/lib/dates";
import { formatMoney, parseMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useErrorText } from "~/modules/auth/use-error-text";
import {
  useRequestWithdrawal,
  useSellerEarnings,
  useSellerLedger,
  useSellerWithdrawals,
} from "~/modules/seller/queries";
import {
  LEDGER_BUCKETS,
  type SellerEarnings,
  type SellerLedgerEntry,
  type SellerWithdrawal,
} from "~/modules/seller/types";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { Skeleton } from "~/ui/skeleton";
import { TOAST_MS } from "~/ui/sonner";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { WithdrawButton } from "~/widgets/seller-shell/store-head";

import { Field, MoneyInput } from "./sell-product-view";

const params = {
  bucket: parseAsStringLiteral(LEDGER_BUCKETS).withDefault("all"),
  page: parseAsInteger.withDefault(1),
  /** The withdrawals' page. */
  wpage: parseAsInteger.withDefault(1),
  /** The Withdraw dialog, opened from the sidebar strip too. */
  withdraw: parseAsBoolean.withDefault(false),
};
/** The panel's own breakpoint, as Shipments. */
const PANEL_PHONE = "(max-width: 767.98px)";
/** $10 at least (PRD §4.24), in cents. */
const MIN = 1000;
const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/;

const PANEL =
  "bg-background md:border-border min-w-0 md:rounded-2xl md:border max-md:border-muted max-md:border-t-8 md:mt-5";
const PANEL_TITLE =
  "flex items-center px-4 pt-4 pb-3 text-[17px] font-bold md:min-h-[60px] md:border-b md:border-border md:px-5 md:py-0";
/** Icon tiles: money in, money out. */
const TONE = { in: "bg-ok/10 text-ok", out: "bg-muted text-foreground" };

/**
 * Earnings (PRD §4.24, §12.7, boards `SellerEarnings`,
 * `MobileSellerEarnings` and their `…Empty`): the black Available card with
 * Withdraw, Pending / Lifetime net / Commission paid, the withdrawals, and
 * the ledger with All / Available / Pending. The store channel keeps it live.
 */
export function SellerEarningsView() {
  const t = useT("seller.earnings");
  const [{ withdraw }, setParams] = useQueryStates(params);
  const earnings = useSellerEarnings().data;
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
      <div className="grid gap-3 px-4 pt-3 pb-4 md:mt-5 md:grid-cols-2 md:gap-4 md:p-0">
        <BalanceCard
          available={earnings?.available}
          onWithdraw={() => void setParams({ withdraw: true })}
        />
        <Summary earnings={earnings} />
      </div>
      <Withdrawals />
      <Ledger />
      <WithdrawDialog
        open={withdraw && !!earnings?.available}
        earnings={earnings}
        onClose={() => void setParams({ withdraw: null })}
      />
    </PanelPage>
  );
}

function BalanceCard({
  available,
  onWithdraw,
}: {
  available: number | undefined;
  onWithdraw: () => void;
}) {
  const t = useT("seller");
  const locale = useLocale() as Locale;
  return (
    <section
      aria-label={t("availableToWithdraw")}
      className="bg-foreground text-background flex flex-col justify-between gap-5 rounded-2xl p-[18px] md:px-[22px] md:pt-[22px] md:pb-5"
    >
      <div className="text-faint flex items-center justify-between gap-3 text-sm font-medium">
        <span className="flex items-center gap-2">
          <Icon icon={Wallet01Icon} size={18} />
          {t("availableToWithdraw")}
        </span>
        <LogoMark size={28} />
      </div>
      <p className="flex flex-col gap-2">
        <strong className="font-price text-[30px] leading-none font-extrabold md:text-[34px] ltr:tracking-[-0.02em]">
          <LoadingNumber value={available} money onDark />
        </strong>
        <span className="text-faint text-[13px]">
          {t("earnings.minimum", { min: formatMoney(MIN, locale) })}
        </span>
      </p>
      <div>
        <WithdrawButton
          onClick={onWithdraw}
          className="bg-background text-foreground hover:bg-muted focus-visible:ring-background focus-visible:ring-offset-foreground relative inline-flex h-10 items-center gap-1.5 overflow-hidden rounded-[10px] px-4 text-sm font-semibold transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        />
      </div>
    </section>
  );
}

/** One card whose three rows share the balance card's height. */
function Summary({ earnings }: { earnings: SellerEarnings | undefined }) {
  const t = useT("seller.earnings");
  const locale = useLocale() as Locale;
  const rate = earnings
    ? formatNumber(earnings.commissionRate, locale, {
        style: "percent",
        maximumFractionDigits: 1,
      })
    : "";
  const rows = [
    ["pending", earnings?.pending, t("pendingSub")],
    ["lifetime", earnings?.lifetimeNet, t("lifetimeSub")],
    ["commission", earnings?.commissionPaid, t("commissionSub", { rate })],
  ] as const;
  return (
    <dl className="border-border flex min-w-0 flex-col rounded-[14px] border md:rounded-2xl">
      {rows.map(([key, value, sub]) => (
        <div
          key={key}
          className="border-border flex flex-1 items-center gap-4 px-4 py-3 not-first:border-t md:px-5"
        >
          <dt className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-sm font-semibold">{t(key)}</b>
            <small className="text-faint truncate text-xs md:text-[13px]">
              {sub}
            </small>
          </dt>
          <dd className="text-[17px] font-extrabold whitespace-nowrap md:text-xl">
            <LoadingNumber value={value} money />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What a paged list shows: its skeleton, error, empty state or rows. */
function listState(query: {
  data?: { pages: { data: unknown[] }[] };
  isPending: boolean;
  isError: boolean;
}) {
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  return query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : rows.length
        ? "ready"
        : "empty";
}

function Withdrawals() {
  const t = useT("seller.earnings");
  const locale = useLocale() as Locale;
  const [{ wpage }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useSellerWithdrawals(phone ? null : wpage, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const state = listState(query);
  const panel = useRef<HTMLElement>(null);
  return (
    <section ref={panel} aria-labelledby="withdrawals" className={PANEL}>
      <h2 id="withdrawals" className={PANEL_TITLE}>
        {t("withdrawals")}
      </h2>
      <Swap id={`${phone ? "" : wpage}-${state}`}>
        {state === "loading" && <RowsSkeleton rows={2} />}
        {state === "error" && <Failed onRetry={() => void query.refetch()} />}
        {state === "empty" && (
          <EmptyState
            size="sm"
            icon={BankIcon}
            title={t("noWithdrawals")}
            description={t("noWithdrawalsText", {
              min: formatMoney(MIN, locale),
            })}
          />
        )}
        {state === "ready" && (
          <ul>
            {rows.map((w) => (
              <WithdrawalRow key={w.id} withdrawal={w} />
            ))}
          </ul>
        )}
      </Swap>
      {state === "ready" && meta && (
        <>
          <PanelPager
            page={meta.page}
            limit={meta.limit}
            total={meta.total}
            onPage={(next) => {
              void setParams({ wpage: next === 1 ? null : next });
              scrollToTop(panel.current);
            }}
          />
          {phone && (
            <LoadingMore
              more={query.hasNextPage}
              busy={query.isFetching}
              onMore={() => void query.fetchNextPage({ cancelRefetch: false })}
            />
          )}
        </>
      )}
    </section>
  );
}

const WITHDRAWAL_TONE: Record<SellerWithdrawal["status"], StatusTone> = {
  pending: "wait",
  approved: "ok",
  rejected: "danger",
};

function WithdrawalRow({ withdrawal: w }: { withdrawal: SellerWithdrawal }) {
  const t = useT("seller.earnings");
  const locale = useLocale() as Locale;
  return (
    <li className="border-border flex items-center gap-3 px-4 py-3 not-first:border-t md:gap-3.5 md:px-5 md:py-3.5">
      <span
        aria-hidden
        className={cn(
          "grid size-10 flex-none place-items-center rounded-full",
          TONE.out,
        )}
      >
        <Icon icon={BankIcon} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px] font-extrabold">
          {formatMoney(w.amount, locale)}
        </b>
        <small className="text-muted-foreground truncate text-[13px]">
          {t("toBank", { last4: w.ibanLast4 })} ·{" "}
          {formatDate(w.createdAt, locale)}
        </small>
        {w.status === "pending" && (
          <small className="text-muted-foreground text-[13px]">
            {t("waitPayout")}
          </small>
        )}
        {w.status === "rejected" && (
          <small className="text-danger text-[13px]">
            {t("rejected", { reason: w.reason ?? "" }).trim()}
          </small>
        )}
      </span>
      <StatusBadge tone={WITHDRAWAL_TONE[w.status]}>
        {t(`status.${w.status}`)}
      </StatusBadge>
    </li>
  );
}

function Ledger() {
  const t = useT("seller.earnings");
  const [{ bucket, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useSellerLedger(bucket, phone ? null : page, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const state = listState(query);
  const panel = useRef<HTMLElement>(null);
  return (
    <section ref={panel} aria-labelledby="ledger" className={PANEL}>
      <div className="md:border-border flex flex-col gap-0.5 px-4 pt-4 pb-3 md:min-h-[60px] md:justify-center md:border-b md:px-5 md:py-3">
        <h2 id="ledger" className="text-[17px] font-bold">
          {t("ledger")}
        </h2>
        <span className="text-muted-foreground text-[13px]">
          {t("ledgerText")}
        </span>
      </div>
      <div className="md:border-border px-4 pb-3 md:border-b md:px-5 md:py-3.5">
        <div
          role="group"
          aria-label={t("balance")}
          className="bg-muted grid grid-cols-3 gap-0.5 rounded-[10px] p-[3px] max-md:w-full md:inline-grid"
        >
          {LEDGER_BUCKETS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={bucket === value}
              onClick={() =>
                void setParams({
                  bucket: value === "all" ? null : value,
                  page: null,
                })
              }
              className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-1 text-[13px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)] md:h-8 md:px-3"
            >
              {t(`buckets.${value}`)}
            </button>
          ))}
        </div>
      </div>
      <Swap id={`${bucket}-${phone ? "" : page}-${state}`}>
        {state === "loading" && <RowsSkeleton rows={5} />}
        {state === "error" && <Failed onRetry={() => void query.refetch()} />}
        {state === "empty" && (
          <EmptyState
            size="sm"
            icon={Invoice01Icon}
            title={t(meta?.empty === false ? "noneHere" : "noMoves")}
            description={t("noMovesText")}
          />
        )}
        {state === "ready" &&
          (phone ? (
            <ul>
              {rows.map((row) => (
                <LedgerRow key={row.id} row={row} />
              ))}
            </ul>
          ) : (
            <LedgerTable rows={rows} />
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
              onMore={() => void query.fetchNextPage({ cancelRefetch: false })}
            />
          )}
        </>
      )}
    </section>
  );
}

/** A ledger row's title, line and icon. */
function useDescribe() {
  const t = useT("seller.earnings.kinds");
  return ({ kind, bucket, amount, order, ibanLast4 }: SellerLedgerEntry) => {
    const number = order?.number ?? "";
    const icon = kind.startsWith("withdrawal")
      ? BankIcon
      : amount >= 0
        ? MoneyReceive01Icon
        : MoneySend01Icon;
    const tone = amount >= 0 ? TONE.in : TONE.out;
    const [title, sub] =
      kind === "sale_pending"
        ? [t("salePending"), t("paid", { number })]
        : kind === "sale_released"
          ? [
              t(bucket === "pending" ? "moved" : "released"),
              t("delivered", { number }),
            ]
          : kind === "sale_reversed"
            ? [t("reversed"), t("cancelled", { number })]
            : kind === "withdrawal"
              ? [t("withdrawal"), t("toBank", { last4: ibanLast4 ?? "" })]
              : kind === "withdrawal_reversed"
                ? [t("returned"), t("returnedSub")]
                : [t("adjustment"), t("adjustmentSub")];
    return { icon, tone, title, sub };
  };
}

function Signed({ amount }: { amount: number }) {
  const locale = useLocale() as Locale;
  return (
    <span
      dir="ltr"
      className={cn("font-bold whitespace-nowrap", amount >= 0 && "text-ok")}
    >
      {amount >= 0 ? "+" : "−"}
      {formatMoney(Math.abs(amount), locale)}
    </span>
  );
}

function BucketTag({ bucket }: { bucket: SellerLedgerEntry["bucket"] }) {
  const t = useT("seller.earnings.buckets");
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center rounded-md px-2 text-xs leading-none font-semibold [text-box:trim-both_cap_alphabetic]",
        bucket === "available" ? "bg-ok/10 text-ok" : "bg-wait/12 text-wait",
      )}
    >
      {t(bucket)}
    </span>
  );
}

function KindIcon({
  row,
  className,
}: {
  row: SellerLedgerEntry;
  className: string;
}) {
  const { icon, tone } = useDescribe()(row);
  return (
    <span
      aria-hidden
      className={cn(
        "grid flex-none place-items-center rounded-full",
        tone,
        className,
      )}
    >
      <Icon icon={icon} size={18} />
    </span>
  );
}

function LedgerTable({ rows }: { rows: SellerLedgerEntry[] }) {
  const t = useT("seller.earnings");
  const locale = useLocale() as Locale;
  const describe = useDescribe();
  const head =
    "bg-muted/50 border-border h-11 border-b px-5 text-[13px] font-semibold text-muted-foreground";
  const cell =
    "border-border h-16 border-b px-5 text-badge-text transition-colors duration-200 group-last:border-b-0 group-hover:bg-muted/50";
  return (
    <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          <th scope="col" className={cn(head, "w-[42%] text-start")}>
            {t("cols.description")}
          </th>
          <th scope="col" className={cn(head, "text-start")}>
            {t("cols.date")}
          </th>
          <th scope="col" className={cn(head, "text-start")}>
            {t("balance")}
          </th>
          <th scope="col" className={cn(head, "text-end")}>
            {t("cols.amount")}
          </th>
          <th scope="col" className={cn(head, "text-end")}>
            {t("cols.after")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const { title, sub } = describe(row);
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
              <td className={cell}>
                <BucketTag bucket={row.bucket} />
              </td>
              <td className={cn(cell, "text-end")}>
                <Signed amount={row.amount} />
              </td>
              <td className={cn(cell, "text-end")}>
                {formatMoney(row.balanceAfter, locale)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function LedgerRow({ row }: { row: SellerLedgerEntry }) {
  const locale = useLocale() as Locale;
  const { title, sub } = useDescribe()(row);
  return (
    <li className="border-border grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 not-first:border-t">
      <KindIcon row={row} className="size-10" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="truncate text-sm font-medium">{title}</b>
        <small className="text-muted-foreground truncate text-xs">
          {sub} · {formatDate(row.at, locale)}
        </small>
      </span>
      <span className="flex flex-col items-end gap-1 text-sm">
        <Signed amount={row.amount} />
        <BucketTag bucket={row.bucket} />
      </span>
    </li>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const t = useT("seller.earnings");
  return (
    <EmptyState
      size="sm"
      icon={Coins01Icon}
      title={t("loadFailed")}
      action={
        <Button variant="secondary" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    />
  );
}

/** Rows shaped like the lists: icon, two lines, the amount. */
function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="border-border grid h-16 grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 px-4 not-first:border-t md:px-5"
        >
          <Skeleton className="size-10 rounded-full" />
          <span className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-36 max-w-full" />
            <Skeleton className="h-3 w-24 max-w-full" />
          </span>
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  );
}

function WithdrawDialog({
  open,
  earnings,
  onClose,
}: {
  open: boolean;
  earnings: SellerEarnings | undefined;
  onClose: () => void;
}) {
  const t = useT("seller.earnings");
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("withdrawTitle")} />
        {/* A fresh form, and a fresh key, each time it opens. */}
        {open && earnings && (
          <WithdrawForm earnings={earnings} onDone={onClose} />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function WithdrawForm({
  earnings,
  onDone,
}: {
  earnings: SellerEarnings;
  onDone: () => void;
}) {
  const t = useT("seller.earnings");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const request = useRequestWithdrawal();
  const [key] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState("");
  const [holderName, setHolder] = useState(earnings.bank?.holderName ?? "");
  const [iban, setIban] = useState(earnings.bank?.iban ?? "");
  const [tried, setTried] = useState(false);
  const { available } = earnings;
  const cents = parseMoney(amount);
  const cleanIban = iban.replace(/\s+/g, "").toUpperCase();
  const bad = {
    amount:
      cents === null || cents < MIN
        ? t("tooLow", { min: formatMoney(MIN, locale) })
        : cents > available
          ? t("tooHigh", { available: formatMoney(available, locale) })
          : undefined,
    holder: holderName.trim().length < 3 ? t("badHolder") : undefined,
    iban: IBAN.test(cleanIban) ? undefined : t("badIban"),
  };
  const shown: Partial<typeof bad> = tried ? bad : {};

  const send = () => {
    if (request.isPending) return;
    if (bad.amount || bad.holder || bad.iban || cents === null) {
      setTried(true);
      return;
    }
    request.mutate(
      { key, amount: cents, holderName: holderName.trim(), iban: cleanIban },
      {
        onSuccess: ({ status }) => {
          toast.success(
            t(status === "approved" ? "paid" : "requested", {
              amount: formatMoney(cents, locale),
            }),
          );
          onDone();
        },
        onError: (e) =>
          toast.error(
            e instanceof ApiError && e.code === "INSUFFICIENT_FUNDS"
              ? t("tooHigh", { available: formatMoney(available, locale) })
              : errorText(e),
            { duration: TOAST_MS.error },
          ),
      },
    );
  };

  return (
    <>
      <ResponsiveDialogBody>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div className="bg-muted flex items-center justify-between rounded-xl px-3.5 py-3 text-sm">
            <span>{t("available")}</span>
            <b className="text-[17px] font-extrabold">
              {formatMoney(available, locale)}
            </b>
          </div>
          <Field id="wd-amount" label={t("amount")} error={shown.amount}>
            <MoneyInput
              id="wd-amount"
              value={amount}
              bad={!!shown.amount}
              onChange={setAmount}
              end={
                <button
                  type="button"
                  onClick={() => setAmount(String(available / 100))}
                  className="text-brand hover:text-brand/80 rounded-md px-1 text-[13px] font-semibold transition-colors duration-200"
                >
                  {t("all")}
                </button>
              }
            />
          </Field>
          <Field id="wd-holder" label={t("holder")} error={shown.holder}>
            <Input
              id="wd-holder"
              value={holderName}
              autoComplete="name"
              maxLength={80}
              aria-invalid={!!shown.holder}
              aria-describedby={shown.holder ? "wd-holder-error" : undefined}
              onChange={(e) => setHolder(e.target.value)}
            />
          </Field>
          <Field id="wd-iban" label={t("iban")} error={shown.iban}>
            <Input
              id="wd-iban"
              dir="ltr"
              value={iban}
              spellCheck={false}
              autoComplete="off"
              maxLength={42}
              aria-invalid={!!shown.iban}
              aria-describedby={shown.iban ? "wd-iban-error" : undefined}
              onChange={(e) => setIban(e.target.value.toUpperCase())}
            />
          </Field>
          <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-[1.45]">
            <Icon
              icon={InformationCircleIcon}
              size={16}
              className="text-faint mt-px flex-none"
            />
            {t("simulated")}
          </p>
          <button type="submit" hidden />
        </form>
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <Button size="lg" loading={request.isPending} onClick={send}>
          {t("requestPayout")}
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}

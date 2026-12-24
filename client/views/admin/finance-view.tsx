"use client";

import {
  Analytics01Icon,
  BankIcon,
  ChartHistogramIcon,
  Coins01Icon,
  InformationCircleIcon,
  Invoice01Icon,
  Store01Icon,
  Tick02Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { AnimatedNumber } from "~/components/animated-number";
import { BusyMark } from "~/components/busy-mark";
import { EmptyState } from "~/components/empty-state";
import { LoadingNumber } from "~/components/loading-number";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
} from "~/components/responsive-dialog";
import { ResponsiveSelect } from "~/components/responsive-select";
import { StatusBadge, type StatusTone } from "~/components/status-badge";
import { Swap } from "~/components/swap";
import { useHydrated } from "~/hooks/use-hydrated";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDateTime } from "~/lib/dates";
import { formatMoney, parseMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import {
  adjust,
  useAdjust,
  useAdjustableAccounts,
  useAdminLedger,
  useAdminWithdrawals,
  useFinanceSummary,
  useWithdrawalAction,
} from "~/modules/admin/queries";
import {
  LEDGER_ACCOUNTS,
  type AdminLedgerEntry,
  type AdminWithdrawal,
  type FinanceSummary,
} from "~/modules/admin/types";
import { useErrorText } from "~/modules/auth/use-error-text";
import { Initials } from "~/modules/auth/components/initials";
import { StoreLogo } from "~/modules/stores/components/store-logo";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Input } from "~/ui/input";
import { TOAST_MS } from "~/ui/sonner";
import { RowsSkeleton } from "~/views/seller/shipments-view";
import { Field, MoneyInput } from "~/views/seller/sell-product-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";
import { SalesChart } from "~/widgets/seller-dashboard/sales-chart";

import {
  AdminHeading,
  AutoTimer,
  listState,
  LoadError,
  TD,
  TH,
} from "./admin-parts";
import {
  daysParser,
  HEAD,
  KpiGrid,
  PANEL,
  PeriodSwitch,
  TITLE,
  TopStores,
  type Kpi,
} from "./dashboard-view";
import { ReasonDialog, useConfirm, useUndo } from "./product-parts";

const params = {
  days: daysParser,
  account: parseAsStringLiteral(LEDGER_ACCOUNTS).withDefault("all"),
  /** The ledger's page. */
  page: parseAsInteger.withDefault(1),
  /** The withdrawals' page. */
  wpage: parseAsInteger.withDefault(1),
};
const PANEL_PHONE = "(max-width: 767.98px)";
const PRESETS = ["iban", "incomplete"] as const;
const TONE: Record<AdminWithdrawal["status"], StatusTone> = {
  pending: "wait",
  approved: "ok",
  rejected: "danger",
};
/** A panel's title row with its grey line. */
function PanelHead({
  title,
  line,
  end,
  busy,
}: {
  title: string;
  line: string;
  end?: React.ReactNode;
  busy?: boolean;
}) {
  return (
    <div className={HEAD}>
      <div className="flex min-w-0 flex-col gap-[3px] md:py-4">
        <h2 className={TITLE}>
          {title}
          <BusyMark on={!!busy} />
        </h2>
        <span className="text-muted-foreground text-[13px]">{line}</span>
      </div>
      {end}
    </div>
  );
}

/**
 * Finance (10M, PRD §4.25, §12.8, boards `AdminFinance`,
 * `MobileAdminFinance` and their `…Empty`): the 7 / 30 days switch, 5 KPI
 * cards, GMV per day, commissions by store, the withdrawals queue (Approve,
 * Reject with a reason, each with Undo) and the read-only ledger with
 * "Adjust a balance".
 */
export function AdminFinanceView() {
  const t = useT("admin.finance");
  const hydrated = useHydrated();
  const [{ days }, setParams] = useQueryStates(params);
  const { data, isPlaceholderData } = useFinanceSummary(days);
  const [adjusting, setAdjusting] = useState(false);
  // Loaded with the button, so the dialog opens on the list.
  useAdjustableAccounts();
  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={
        <AdminHeading
          title={t("title")}
          intro={t("intro")}
          action={
            <div className="flex shrink-0 items-center gap-3">
              <PeriodSwitch
                days={days}
                onChange={(v) => void setParams({ days: v })}
              />
              <Button
                variant="secondary"
                icon={<Icon icon={Coins01Icon} />}
                disabled={!hydrated}
                onClick={() => setAdjusting(true)}
              >
                {t("adjust")}
              </Button>
            </div>
          }
        />
      }
      action={
        <Button
          variant="ghost"
          size="sm"
          className="me-1"
          disabled={!hydrated}
          onClick={() => setAdjusting(true)}
        >
          {t("adjustShort")}
        </Button>
      }
    >
      <div className="flex flex-col md:mt-5 md:gap-5">
        <div className="px-4 pt-3 md:hidden">
          <PeriodSwitch
            days={days}
            onChange={(v) => void setParams({ days: v })}
          />
        </div>
        <Kpis data={data} />
        <div className="grid items-stretch md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:gap-5">
          <section aria-label={t("chart")} className={PANEL}>
            <PanelHead
              title={t("chart")}
              line={t("chartHint")}
              busy={isPlaceholderData}
            />
            <div className="px-4 pb-5 md:px-5 md:pt-4">
              <Swap id={data ? "ready" : "loading"}>
                <SalesChart chart={data?.chart} emptyText={t("chartEmpty")} />
              </Swap>
            </div>
          </section>
          <TopStores rows={data?.topStores} commissions />
        </div>
        <Withdrawals />
        <Ledger />
      </div>
      <AdjustDialog open={adjusting} onClose={() => setAdjusting(false)} />
    </PanelPage>
  );
}

function Kpis({ data }: { data: FinanceSummary | undefined }) {
  const t = useT("admin.finance");
  const locale = useLocale() as Locale;
  const k = data?.kpis;
  const cards: Kpi[] = [
    {
      key: "gmv",
      icon: ChartHistogramIcon,
      value: <LoadingNumber value={k?.gmv} money />,
      sub: k && (k.gmv ? t("orders", { count: k.orders }) : t("noSales")),
    },
    {
      key: "revenue",
      icon: Coins01Icon,
      value: <LoadingNumber value={k?.revenue} money />,
      sub: t("afterDiscounts"),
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
      key: "sellerBalances",
      icon: Store01Icon,
      value: (
        <LoadingNumber
          value={k && k.sellerBalances.available + k.sellerBalances.pending}
          money
        />
      ),
      sub: t("availablePending"),
    },
    {
      key: "deposits",
      icon: Wallet01Icon,
      value: <LoadingNumber value={k?.deposits} money />,
      sub: t("throughGateway"),
    },
  ];
  return <KpiGrid cards={cards} label={(key) => t(`kpis.${key}`)} />;
}

/** The withdrawals: the waiting ones first, with Reject and Approve. */
function Withdrawals() {
  const t = useT("admin.finance");
  const [{ wpage }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminWithdrawals(phone ? null : wpage, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const state = listState({ ...query, count: rows.length });
  const panel = useRef<HTMLElement>(null);
  return (
    <section ref={panel} aria-label={t("withdrawals")} className={PANEL}>
      <PanelHead
        title={t("withdrawals")}
        line={t("withdrawalsLine")}
        busy={query.isPlaceholderData}
      />
      <Swap id={`${phone ? "" : wpage}-${state}`}>
        {state === "loading" && <RowsSkeleton />}
        {state === "error" && (
          <LoadError icon={BankIcon} onRetry={() => void query.refetch()} />
        )}
        {state === "empty" && (
          <EmptyState
            size="sm"
            icon={BankIcon}
            title={t("noWithdrawals")}
            description={t("noWithdrawalsText")}
          />
        )}
        {state === "ready" &&
          (phone ? (
            <ul>
              {rows.map((w) => (
                <WithdrawalPhoneRow key={w.id} w={w} />
              ))}
            </ul>
          ) : (
            <table className="w-full table-fixed border-collapse">
              <thead>
                <tr>
                  <th scope="col" className={cn(TH, "ps-5")}>
                    {t("cols.store")}
                  </th>
                  <th scope="col" className={cn(TH, "w-[130px] text-end")}>
                    {t("cols.amount")}
                  </th>
                  <th scope="col" className={cn(TH, "w-[170px]")}>
                    {t("cols.to")}
                  </th>
                  <th scope="col" className={cn(TH, "w-[230px]")}>
                    {t("cols.requested")}
                  </th>
                  <th scope="col" className={cn(TH, "w-[200px] pe-5")}>
                    <span className="sr-only">{t("cols.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => (
                  <WithdrawalRow key={w.id} w={w} />
                ))}
              </tbody>
            </table>
          ))}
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

/** What a decided withdrawal says under its pill. */
function useDecided() {
  const t = useT("admin.finance");
  const locale = useLocale() as Locale;
  return (w: AdminWithdrawal) =>
    w.status === "rejected"
      ? (w.reason ?? "")
      : w.decidedAt
        ? t("sentAt", { at: formatDateTime(w.decidedAt, locale) })
        : "";
}

function WithdrawalRow({ w }: { w: AdminWithdrawal }) {
  const t = useT("admin.finance");
  const locale = useLocale() as Locale;
  const decided = useDecided();
  return (
    <tr>
      <td className={cn(TD, "ps-5")}>
        <span className="flex min-w-0 items-center gap-2.5">
          <StoreLogo store={w.store} size={32} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">
              {w.store.name}
            </span>
            <small className="text-muted-foreground block truncate text-[13px]">
              {w.owner ?? w.holderName}
            </small>
          </span>
        </span>
      </td>
      <td className={cn(TD, "text-end")}>
        <AnimatedNumber
          value={w.amount}
          money
          className="font-price text-sm font-bold"
        />
      </td>
      <td className={cn(TD, "text-sm")}>{t("iban", { last4: w.ibanLast4 })}</td>
      <td className={TD}>
        {w.status === "pending" ? (
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm">
              {formatDateTime(w.createdAt, locale)}
            </span>
            <AutoTimer at={w.autoAt} />
          </span>
        ) : (
          <span className="flex min-w-0 flex-col items-start gap-1">
            <StatusBadge tone={TONE[w.status]}>
              {t(`status.${w.status}`)}
            </StatusBadge>
            <small className="text-muted-foreground max-w-full truncate text-[13px]">
              {decided(w)}
            </small>
          </span>
        )}
      </td>
      <td className={cn(TD, "pe-5")}>
        <WithdrawalActions w={w} />
      </td>
    </tr>
  );
}

function WithdrawalPhoneRow({ w }: { w: AdminWithdrawal }) {
  const t = useT("admin.finance");
  const locale = useLocale() as Locale;
  const decided = useDecided();
  return (
    <li className="border-border flex items-start gap-3 px-4 py-3.5 not-first:border-t">
      <StoreLogo store={w.store} size={36} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center justify-between gap-3">
          <b className="truncate text-sm font-semibold">{w.store.name}</b>
          <b className="font-price shrink-0 text-sm font-bold">
            <AnimatedNumber value={w.amount} money />
          </b>
        </span>
        <small className="text-muted-foreground truncate text-[13px]">
          {t("iban", { last4: w.ibanLast4 })} ·{" "}
          {formatDateTime(w.createdAt, locale)}
        </small>
        <AutoTimer at={w.autoAt} />
        {w.status === "pending" ? (
          <span className="mt-1.5">
            <WithdrawalActions w={w} />
          </span>
        ) : (
          <span className="flex items-center justify-between gap-3">
            <small className="text-muted-foreground truncate text-[13px]">
              {decided(w)}
            </small>
            <StatusBadge tone={TONE[w.status]}>
              {t(`status.${w.status}`)}
            </StatusBadge>
          </span>
        )}
      </span>
    </li>
  );
}

/** Reject (asks why) and Approve (asks first), each with Undo. */
function WithdrawalActions({ w }: { w: AdminWithdrawal }) {
  const t = useT("admin.finance");
  const locale = useLocale() as Locale;
  const action = useWithdrawalAction();
  const [dialog, confirm] = useConfirm();
  const [rejecting, setRejecting] = useState(false);
  if (w.status !== "pending") return null;
  const amount = formatMoney(w.amount, locale);
  const reopen = () => action.mutateAsync({ kind: "reopen", id: w.id });
  return (
    <span className="flex gap-2 md:justify-end max-md:[&>*]:flex-1">
      <Button variant="secondary" size="sm" onClick={() => setRejecting(true)}>
        {t("reject")}
      </Button>
      <Button
        size="sm"
        icon={<Icon icon={Tick02Icon} />}
        onClick={() =>
          confirm({
            title: t("approveTitle", { amount, store: w.store.name }),
            text: t("approveText"),
            ok: t("approve"),
            run: () => action.mutateAsync({ kind: "approve", id: w.id }),
            done: t("approved", { amount, store: w.store.name }),
            undo: reopen,
          })
        }
      >
        {t("approve")}
      </Button>
      <ReasonDialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        title={t("rejectTitle")}
        text={t("rejectText")}
        presets={PRESETS.map((key) => t(`presets.${key}`))}
        run={(reason) =>
          action.mutateAsync({ kind: "reject", id: w.id, reason })
        }
        done={t("rejected", { amount })}
        undo={reopen}
      />
      {dialog}
    </span>
  );
}

/** Every money move, newest first, read-only; by kind of account. */
function Ledger() {
  const t = useT("admin.finance");
  const [{ account, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAdminLedger(account, phone ? null : page, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const state = listState({ ...query, count: rows.length });
  const panel = useRef<HTMLElement>(null);
  return (
    <section ref={panel} aria-label={t("ledger")} className={PANEL}>
      <PanelHead
        title={t("ledger")}
        line={t("ledgerLine")}
        busy={query.isPlaceholderData}
        end={
          <ResponsiveSelect
            size="sm"
            label={t("account")}
            value={account}
            onValueChange={(next) =>
              void setParams({
                account: next === "all" ? null : (next as typeof account),
                page: null,
              })
            }
            options={LEDGER_ACCOUNTS.map((value) => ({
              value,
              label: t(`accounts.${value}`),
            }))}
            className="w-[150px] shrink-0 md:w-[170px]"
          />
        }
      />
      <Swap id={`${account}-${phone ? "" : page}-${state}`}>
        {state === "loading" && <RowsSkeleton />}
        {state === "error" && (
          <LoadError
            icon={Invoice01Icon}
            onRetry={() => void query.refetch()}
          />
        )}
        {state === "empty" && (
          <EmptyState
            size="sm"
            icon={Invoice01Icon}
            title={t(meta?.empty === false ? "noneHere" : "noMoves")}
            description={t(
              meta?.empty === false ? "noneHereText" : "noMovesText",
            )}
          />
        )}
        {state === "ready" &&
          (phone ? (
            <ul>
              {rows.map((row) => (
                <LedgerPhoneRow key={row.id} row={row} />
              ))}
            </ul>
          ) : (
            <table className="w-full table-fixed border-collapse">
              <thead>
                <tr>
                  <th scope="col" className={cn(TH, "w-[170px] ps-5")}>
                    {t("cols.time")}
                  </th>
                  <th scope="col" className={TH}>
                    {t("cols.account")}
                  </th>
                  <th scope="col" className={TH}>
                    {t("cols.entry")}
                  </th>
                  <th scope="col" className={cn(TH, "w-[140px] pe-5 text-end")}>
                    {t("cols.amount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <LedgerRow key={row.id} row={row} />
                ))}
              </tbody>
            </table>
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

/** A row's account (photo or logo, name, which balance) and entry. */
function useEntry() {
  const t = useT("admin.finance");
  return (row: AdminLedgerEntry) => {
    const a = row.account;
    const name = a.type === "platform" ? t("platform") : a.name;
    const lead =
      a.type === "store" ? (
        <StoreLogo store={a} size={32} />
      ) : a.type === "wallet" ? (
        <Initials
          name={a.name}
          src={a.avatarUrl}
          className="size-8 text-[11px]"
        />
      ) : (
        <StoreLogo
          store={{ name: "Vendora", logo: null, isPlatform: true }}
          size={32}
        />
      );
    const kind = t.has(`kinds.${row.kind}`)
      ? t(`kinds.${row.kind}` as "kinds.deposit")
      : row.kind;
    const ref =
      row.note ??
      row.order?.number ??
      (row.bucket === "pending" ? t("pendingBucket") : "");
    return {
      name,
      lead,
      balance: t(`accountTypes.${a.type}`),
      kind,
      ref,
    };
  };
}

function Signed({ amount }: { amount: number }) {
  return (
    <span
      className={cn("font-price text-sm font-bold", amount > 0 && "text-ok")}
    >
      {amount > 0 ? "+" : "−"}
      <AnimatedNumber value={Math.abs(amount)} money />
    </span>
  );
}

function LedgerRow({ row }: { row: AdminLedgerEntry }) {
  const locale = useLocale() as Locale;
  const e = useEntry()(row);
  return (
    <tr>
      <td className={cn(TD, "ps-5 text-sm")}>
        {formatDateTime(row.at, locale)}
      </td>
      <td className={TD}>
        <span className="flex min-w-0 items-center gap-2.5">
          {e.lead}
          <span className="min-w-0">
            <span className="block truncate text-sm">{e.name}</span>
            <small className="text-muted-foreground block truncate text-[13px]">
              {e.balance}
            </small>
          </span>
        </span>
      </td>
      <td className={TD}>
        <span className="block truncate text-sm">{e.kind}</span>
        <small className="text-muted-foreground block truncate text-[13px]">
          {e.ref}
        </small>
      </td>
      <td className={cn(TD, "pe-5 text-end")}>
        <Signed amount={row.amount} />
      </td>
    </tr>
  );
}

function LedgerPhoneRow({ row }: { row: AdminLedgerEntry }) {
  const locale = useLocale() as Locale;
  const e = useEntry()(row);
  return (
    <li className="border-border flex items-center gap-3 px-4 py-3 not-first:border-t">
      {e.lead}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center justify-between gap-3">
          <b className="truncate text-sm font-semibold">
            {e.name} · {e.kind}
          </b>
          <Signed amount={row.amount} />
        </span>
        <small className="text-muted-foreground truncate text-[13px]">
          {[e.balance, e.ref, formatDateTime(row.at, locale)]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
    </li>
  );
}

const MIN_NOTE = 5;

/** "Adjust a balance" (PRD §4.25): a wallet or a store, add or take, the
 * amount and a note. It becomes a ledger entry; Undo is the opposite one. */
function AdjustDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useT("admin.finance");
  const locale = useLocale() as Locale;
  const errorText = useErrorText();
  const undoOf = useUndo();
  const accounts = useAdjustableAccounts().data;
  const save = useAdjust();
  const empty = { owner: "", take: false, amount: "", note: "" };
  const [form, setForm] = useState(empty);
  const [tried, setTried] = useState(false);
  const cents = parseMoney(form.amount);
  const picked = accounts?.find((a) => a.owner === form.owner);
  const bad = {
    owner: !picked,
    amount: !cents,
    note: form.note.trim().length < MIN_NOTE,
  };
  const close = () => {
    if (save.isPending) return;
    onClose();
    setForm(empty);
    setTried(false);
  };
  const submit = () => {
    if (bad.owner || bad.amount || bad.note) return setTried(true);
    const amount = form.take ? -cents! : cents!;
    const note = form.note.trim();
    save.mutate(
      { owner: form.owner, amount, note },
      {
        onSuccess: () => {
          const money = formatMoney(cents!, locale);
          toast.success(
            t(form.take ? "took" : "added", { amount: money }),
            undoOf(() =>
              adjust({
                owner: form.owner,
                amount: -amount,
                note: t("undoNote"),
              }),
            ),
          );
          onClose();
          setForm(empty);
          setTried(false);
        },
        onError: (e) => toast.error(errorText(e), { duration: TOAST_MS.error }),
      },
    );
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={(o) => !o && close()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader title={t("adjust")} />
        <ResponsiveDialogBody className="gap-4 py-5">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t("account")}</span>
            <ResponsiveSelect
              label={t("account")}
              placeholder={t("pickAccount")}
              value={form.owner || null}
              onValueChange={(owner) => setForm((f) => ({ ...f, owner }))}
              options={(accounts ?? []).map((a) => ({
                value: a.owner,
                label: `${a.name} · ${t(`accountTypes.${a.type}`)}`,
              }))}
            />
            {picked && (
              <small className="text-muted-foreground text-[13px]">
                {t("holds", { amount: formatMoney(picked.available, locale) })}
              </small>
            )}
            {tried && bad.owner && (
              <small className="text-brand text-[13px]">
                {t("pickAccount")}
              </small>
            )}
          </div>
          <div
            role="group"
            aria-label={t("direction")}
            className="bg-muted grid grid-cols-2 gap-0.5 rounded-[10px] p-[3px]"
          >
            {[false, true].map((take) => (
              <button
                key={String(take)}
                type="button"
                aria-pressed={form.take === take}
                onClick={() => setForm((f) => ({ ...f, take }))}
                className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring h-[34px] rounded-lg px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-200 outline-none focus-visible:ring-2 aria-pressed:font-semibold aria-pressed:shadow-[0_1px_3px_rgb(15_16_18/0.12)]"
              >
                {t(take ? "take" : "add")}
              </button>
            ))}
          </div>
          <Field
            id="adjust-amount"
            label={t("amount")}
            error={tried && bad.amount ? t("amountError") : undefined}
          >
            <MoneyInput
              id="adjust-amount"
              value={form.amount}
              bad={tried && bad.amount}
              onChange={(amount) => setForm((f) => ({ ...f, amount }))}
            />
          </Field>
          <Field
            id="adjust-note"
            label={t("note")}
            error={tried && bad.note ? t("noteError") : undefined}
          >
            <Input
              id="adjust-note"
              value={form.note}
              maxLength={200}
              placeholder={t("notePlaceholder")}
              aria-invalid={tried && bad.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </Field>
          <p className="text-muted-foreground flex items-start gap-2 text-[13px] leading-[1.45]">
            <Icon
              icon={InformationCircleIcon}
              size={16}
              className="text-faint mt-px flex-none"
            />
            {t("adjustNote")}
          </p>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button
            size="lg"
            loading={save.isPending}
            onClick={submit}
            className="w-full"
          >
            {t("saveAdjustment")}
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

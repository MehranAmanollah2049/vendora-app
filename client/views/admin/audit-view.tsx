"use client";

import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Audit01Icon,
  RepeatIcon,
} from "@hugeicons/core-free-icons";
import { useLocale } from "next-intl";
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
} from "nuqs";
import { useRef, useState } from "react";

import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { ResponsiveSelect } from "~/components/responsive-select";
import { Swap } from "~/components/swap";
import { useMediaQuery } from "~/hooks/use-media-query";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDateTime } from "~/lib/dates";
import { formatMoney } from "~/lib/money";
import { formatNumber } from "~/lib/numbers";
import { scrollToTop } from "~/lib/scroll-to-top";
import { cn } from "~/lib/utils";
import { useAuditLog } from "~/modules/admin/queries";
import {
  AUDIT_ACTORS,
  type AdminAuditEntry,
  type AuditActor,
} from "~/modules/admin/types";
import { Initials } from "~/modules/auth/components/initials";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Search } from "~/views/account/orders-view";
import { RowsSkeleton } from "~/views/seller/shipments-view";
import { LoadingMore, PanelPager } from "~/widgets/account-shell/panel-pager";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import {
  AdminHeading,
  LoadError,
  Panel,
  TD,
  TH,
  listState,
} from "./admin-parts";

const params = {
  actor: parseAsStringLiteral(AUDIT_ACTORS).withDefault("all"),
  q: parseAsString.withDefault(""),
  page: parseAsInteger.withDefault(1),
};
const PANEL_PHONE = "(max-width: 767.98px)";

type Change = AdminAuditEntry["changes"][number];

const MONEY =
  /^(amount|price|salePrice|shippingFee|freeShippingOver|minSubtotal|maxDiscount)$/;
const ISO_DATE = /^\d{4}-\d\d-\d\dT/;
/** `paymentTimeoutMin` → "Payment timeout min"; `awaiting_payment` →
 * "Awaiting payment": the fallback for names with no translation. */
const humanize = (name: string) => {
  const words = name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const keyOf = (name: string) => name.replace(/[.-]/g, "_");

/** Turns audit names and raw values into words in the page's language. */
function useAuditText() {
  const t = useT("admin.audit");
  const locale = useLocale() as Locale;
  const text = (value: unknown): string =>
    value && typeof value === "object" && !Array.isArray(value)
      ? ((value as Partial<Record<Locale, string>>)[locale] ??
        (value as { en?: string }).en ??
        "")
      : String(value ?? "");
  // The arrow character doesn't mirror by itself in right-to-left text.
  const arrow = locale === "en" ? "→" : "←";
  const field = (name: string) =>
    t.has(`fields.${keyOf(name)}`)
      ? t(`fields.${keyOf(name)}`)
      : humanize(name.split(".").at(-1) ?? name);
  const value = (name: string, v: unknown): string => {
    const key = name.split(".").at(-1) ?? name;
    if (v === null || v === undefined || v === "") return t("none");
    if (typeof v === "boolean") return t(v ? "yes" : "no");
    if (Array.isArray(v)) return t("items", { count: v.length });
    if (typeof v === "number") {
      if (MONEY.test(key)) return formatMoney(v, locale);
      if (key === "commissionRate")
        return formatNumber(v, locale, { style: "percent" });
      if (key === "intervalSec") return t("seconds", { count: v });
      if (key === "paymentTimeoutMin") return t("minutes", { count: v });
      if (key === "returnDays") return t("days", { count: v });
      return formatNumber(v, locale);
    }
    if (typeof v === "string") {
      if (ISO_DATE.test(v)) return formatDateTime(v, locale);
      if (/^[a-z_]+$/.test(v))
        return t.has(`values.${v}`) ? t(`values.${v}`) : humanize(v);
      return v;
    }
    return text(v) || JSON.stringify(v);
  };
  return {
    action: (row: AdminAuditEntry) =>
      t.has(`actions.${keyOf(row.action)}`)
        ? t(`actions.${keyOf(row.action)}`)
        : humanize(row.action.split(".").join(" ")),
    target: (row: AdminAuditEntry) => text(row.target),
    field,
    value,
    /** One line for the collapsed row. */
    summary: (changes: Change[]) => {
      const [only] = changes;
      if (!only) return "";
      if (changes.length > 1) return t("changes", { count: changes.length });
      if (!("to" in only) && !("from" in only)) return field(only.field);
      return "from" in only
        ? `${field(only.field)}: ${value(only.field, only.from)} ${arrow} ${value(only.field, only.to)}`
        : `${field(only.field)}: ${value(only.field, only.to)}`;
    },
  };
}

/** The opened row: every changed field, before → after. */
function ChangeList({ changes }: { changes: Change[] }) {
  const t = useT("admin.audit");
  const words = useAuditText();
  return (
    <dl className="bg-muted divide-border divide-y rounded-xl text-[13px]">
      {changes.map((c) => (
        <div
          key={c.field}
          className="grid gap-x-3 gap-y-1 px-4 py-2.5 md:grid-cols-[180px_minmax(0,1fr)] md:items-baseline"
        >
          <dt className="text-muted-foreground truncate">
            {words.field(c.field)}
          </dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            {!("to" in c) && !("from" in c) ? (
              <span className="text-muted-foreground">{t("tooBig")}</span>
            ) : (
              <>
                {"from" in c && (
                  <>
                    <span className="text-muted-foreground break-words">
                      {words.value(c.field, c.from)}
                    </span>
                    <Icon
                      icon={ArrowRight01Icon}
                      size={14}
                      className="text-faint shrink-0 rtl:-scale-x-100"
                    />
                  </>
                )}
                <span className="font-medium break-words">
                  {words.value(c.field, c.to)}
                </span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The open/closed chevron of a row that has changes to show. */
function Chevron({ open }: { open: boolean }) {
  return (
    <Icon
      icon={ArrowDown01Icon}
      size={18}
      className={cn(
        "text-muted-foreground transition-transform duration-200",
        open && "rotate-180",
      )}
    />
  );
}

/**
 * Audit log (10P, PRD §12.8, boards `AdminAudit`, `MobileAdminAudit` and
 * their `…Empty`): every admin action and auto-process step, newest first,
 * searchable by action and filtered by who did it.
 */
export function AdminAuditView() {
  const t = useT("admin.audit");
  const [{ actor, q, page }, setParams] = useQueryStates(params);
  const phone = useMediaQuery(PANEL_PHONE);
  const query = useAuditLog(actor, q, phone ? null : page, phone !== null);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  const meta = query.data?.pages[0]?.meta;
  const panel = useRef<HTMLElement>(null);
  const state = listState({ ...query, count: rows.length });
  const nothingYet = meta?.empty !== false && !q && actor === "all";

  return (
    <PanelPage
      title={t("title")}
      back="/admin"
      heading={<AdminHeading title={t("title")} intro={t("intro")} />}
    >
      <Panel ref={panel} label={t("title")}>
        <div className="md:border-border flex gap-2 max-md:mx-4 max-md:my-3 md:justify-end md:border-b md:px-5 md:py-3">
          <Search
            q={q}
            busy={!!q && query.isFetching}
            label={t("search")}
            onSearch={(next) => void setParams({ q: next || null, page: null })}
            className="max-md:min-w-0 max-md:flex-1"
          />
          <div className="w-[136px] shrink-0 md:w-auto">
            <ResponsiveSelect
              size="sm"
              sheet
              label={t("doneBy")}
              value={actor}
              onValueChange={(next) =>
                void setParams({
                  actor: next === "all" ? null : (next as AuditActor),
                  page: null,
                })
              }
              options={AUDIT_ACTORS.map((value) => ({
                value,
                label: t(`actors.${value}`),
              }))}
              className="shrink-0 max-md:h-11 max-md:w-full md:w-[160px]"
            />
          </div>
        </div>
        <Swap id={`${actor}-${q}-${phone ? "" : page}-${state}`}>
          {state === "loading" && <RowsSkeleton />}
          {state === "error" && (
            <LoadError
              icon={Audit01Icon}
              onRetry={() => void query.refetch()}
            />
          )}
          {state === "empty" && (
            <EmptyState
              icon={Audit01Icon}
              title={t(nothingYet ? "empty" : "noMatch")}
              description={t(nothingYet ? "emptyText" : "noMatchText")}
            />
          )}
          {state === "ready" &&
            (phone ? (
              <ul>
                {rows.map((row) => (
                  <PhoneRow key={row.id} row={row} />
                ))}
              </ul>
            ) : (
              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr>
                    <th scope="col" className={cn(TH, "w-[170px] ps-5")}>
                      {t("cols.time")}
                    </th>
                    <th scope="col" className={cn(TH, "w-[210px]")}>
                      {t("cols.who")}
                    </th>
                    <th scope="col" className={TH}>
                      {t("cols.action")}
                    </th>
                    <th scope="col" className={cn(TH, "w-[280px]")}>
                      {t("cols.changes")}
                    </th>
                    <th scope="col" className={cn(TH, "w-14 pe-5")}>
                      <span className="sr-only">{t("details")}</span>
                    </th>
                  </tr>
                </thead>
                {rows.map((row) => (
                  <Row key={row.id} row={row} />
                ))}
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

/** Who did it: their photo and name, or the auto-process mark. */
function useWho() {
  const t = useT("admin.audit");
  return (row: AdminAuditEntry) =>
    row.actor === "auto"
      ? {
          lead: (
            <span className="bg-muted text-foreground grid size-8 shrink-0 place-items-center rounded-full">
              <Icon icon={RepeatIcon} size={16} />
            </span>
          ),
          name: t("auto"),
          role: t("system"),
        }
      : {
          lead: (
            <Initials
              name={row.actor.name || "?"}
              src={row.actor.avatarUrl}
              className="size-8 text-[11px]"
            />
          ),
          name: row.actor.name || t("former"),
          role: t("admin"),
        };
}

function Row({ row }: { row: AdminAuditEntry }) {
  const t = useT("admin.audit");
  const locale = useLocale() as Locale;
  const who = useWho()(row);
  const words = useAuditText();
  const [open, setOpen] = useState(false);
  const can = row.changes.length > 0;
  const target = words.target(row);
  const summary = words.summary(row.changes);
  return (
    <tbody>
      <tr
        onClick={can ? () => setOpen(!open) : undefined}
        className={cn(
          can && "hover:bg-muted/60 cursor-pointer transition-colors",
        )}
      >
        <td className={cn(TD, "ps-5 text-sm")}>
          {formatDateTime(row.at, locale)}
        </td>
        <td className={TD}>
          <span className="flex min-w-0 items-center gap-2.5">
            {who.lead}
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">
                {who.name}
              </span>
              <small className="text-muted-foreground block truncate text-[13px]">
                {who.role}
              </small>
            </span>
          </span>
        </td>
        <td className={TD}>
          <span className="block truncate text-sm font-semibold">
            {words.action(row)}
          </span>
          {target && (
            <small className="text-muted-foreground block truncate text-[13px]">
              {target}
            </small>
          )}
        </td>
        <td className={TD}>
          <span className="text-muted-foreground block truncate text-[13px]">
            {summary || "—"}
          </span>
        </td>
        <td className={cn(TD, "pe-5 text-end")}>
          {can && (
            <button
              type="button"
              aria-expanded={open}
              aria-label={t("details")}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(!open);
              }}
              className="hover:bg-muted focus-visible:ring-ring inline-grid size-9 place-items-center rounded-[10px] outline-none focus-visible:ring-2"
            >
              <Chevron open={open} />
            </button>
          )}
        </td>
      </tr>
      {can && (
        <tr>
          <td colSpan={5} className="p-0">
            <Collapse show={open}>
              <div className="px-5 pb-4">
                <ChangeList changes={row.changes} />
              </div>
            </Collapse>
          </td>
        </tr>
      )}
    </tbody>
  );
}

function PhoneRow({ row }: { row: AdminAuditEntry }) {
  const t = useT("admin.audit");
  const locale = useLocale() as Locale;
  const who = useWho()(row);
  const words = useAuditText();
  const [open, setOpen] = useState(false);
  const can = row.changes.length > 0;
  const target = words.target(row);
  const summary = words.summary(row.changes);
  const body = (
    <>
      {who.lead}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="truncate text-sm font-semibold">{words.action(row)}</b>
        {target && <small className="truncate text-[13px]">{target}</small>}
        <small className="text-muted-foreground truncate text-[13px]">
          {who.name} · {formatDateTime(row.at, locale)}
        </small>
        {summary && !open && (
          <small className="text-muted-foreground truncate text-[13px]">
            {summary}
          </small>
        )}
      </span>
    </>
  );
  return (
    <li className="border-border not-first:border-t">
      {can ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${words.action(row)}, ${t("details")}`}
          onClick={() => setOpen(!open)}
          className="relative flex w-full items-start gap-3 px-4 py-3 text-start outline-none"
        >
          <Ripple />
          {body}
          <span className="mt-1.5 shrink-0">
            <Chevron open={open} />
          </span>
        </button>
      ) : (
        <div className="flex items-start gap-3 px-4 py-3">{body}</div>
      )}
      {can && (
        <Collapse show={open}>
          <div className="px-4 pb-4">
            <ChangeList changes={row.changes} />
          </div>
        </Collapse>
      )}
    </li>
  );
}

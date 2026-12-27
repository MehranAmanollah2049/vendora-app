"use client";

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect, type ReactNode } from "react";

import { useNow } from "~/hooks/use-now";

import { EmptyState } from "~/components/empty-state";
import { MovingRow } from "~/components/moving";
import { RollingText } from "~/components/rolling-text";
import { Link, useRouter } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { api } from "~/lib/api-client";
import { localizeDigits } from "~/lib/numbers";
import { adminKeys, useAdminSummary } from "~/modules/admin/queries";
import { Initials } from "~/modules/auth/components/initials";
import { Button } from "~/ui/button";
import { Icon, type IconSvgElement } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Tabs, TabsIndicator, TabsList } from "~/ui/tabs";
import { TabButton } from "~/views/seller/shipments-view";

/** The desktop title row of an admin page (PRD §12.8): the title, the line
 * saying what the page is for, and the page's action at the end. */
export function AdminHeading({
  title,
  intro,
  action,
}: {
  title: string;
  intro: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 max-md:hidden">
      <div>
        <h1 className="text-[26px] font-bold">{title}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{intro}</p>
      </div>
      {action}
    </div>
  );
}

/** The panel's tab row with counts (as Products), and `end` (search,
 * filters) beside it on desktop. */
export function PanelTabs<T extends string>({
  value,
  tabs,
  label,
  onChange,
  end,
}: {
  value: T;
  tabs: { value: T; label: string; count: number | undefined }[];
  label: string;
  onChange: (value: T) => void;
  end?: ReactNode;
}) {
  return (
    <Tabs value={value} onValueChange={(v: T) => onChange(v)}>
      <div className="border-border flex items-stretch border-b px-2 md:px-3">
        <TabsList
          aria-label={label}
          className="relative flex flex-1 items-stretch md:flex-none md:gap-1 max-md:[&>*]:flex-1"
        >
          {tabs.map((tab) => (
            <TabButton
              key={tab.value}
              value={tab.value}
              count={tab.count}
              label={tab.label}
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
        {end && (
          <div className="ms-auto flex items-center gap-2 self-center max-md:hidden">
            {end}
          </div>
        )}
      </div>
    </Tabs>
  );
}

/** What a list shows: its skeleton, its error, its empty state or rows. */
export const listState = (q: {
  isError: boolean;
  isPending: boolean;
  count: number;
}) =>
  q.isError
    ? "error"
    : q.isPending
      ? "loading"
      : q.count
        ? "ready"
        : ("empty" as const);

/** "We couldn't load…" with Try again. */
export function LoadError({
  icon,
  onRetry,
}: {
  icon: IconSvgElement;
  onRetry: () => void;
}) {
  const t = useT("admin");
  return (
    <EmptyState
      icon={icon}
      title={t("loadFailed")}
      action={
        <Button variant="secondary" onClick={onRetry}>
          {t("retry")}
        </Button>
      }
    />
  );
}

/** The white panel a page's list sits in (a frame on desktop). */
export function Panel({
  label,
  className,
  children,
  ref,
}: {
  label: string;
  className?: string;
  children: ReactNode;
  ref?: React.Ref<HTMLElement>;
}) {
  return (
    <section
      ref={ref}
      aria-label={label}
      className={cn(
        "bg-background md:border-border md:mt-5 md:rounded-2xl md:border",
        className,
      )}
    >
      {children}
    </section>
  );
}

export const TH =
  "text-muted-foreground h-11 px-3 text-start text-xs font-medium";
/** A table cell of the admin lists. */
export const TD = "border-border h-[72px] border-t px-3 align-middle";

/** Two lines in a cell: the main text and a grey one under it. */
export function Cell({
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

/** A person's photo (initials without one), name and a grey line. */
export function Person({
  name,
  src,
  sub,
  label = name,
}: {
  name: string;
  src: string | null;
  sub: ReactNode;
  /** The shown name, when it says more than the name ("… (you)"). */
  label?: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Initials name={name} src={src} className="size-8 text-[11px]" />
      <span className="min-w-0">
        <Cell main={label} sub={sub} />
      </span>
    </span>
  );
}

/** A desktop table whose rows open a page: it ends with the chevron column
 * (PRD §12.8). */
export function Table({
  cols,
  children,
}: {
  /** Name and width class; the last is a number, at the end. */
  cols: [string, string?][];
  children: ReactNode;
}) {
  const t = useT("admin");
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
            <span className="sr-only">{t("openCol")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {/* Rows that arrive, leave or move live animate (PRD §14.1). */}
        <AnimatePresence initial={false}>{children}</AnimatePresence>
      </tbody>
    </table>
  );
}

/** A desktop row that opens `href`, ending with the chevron. */
export function Row({
  href,
  label,
  children,
}: {
  href: string;
  /** The chevron's name, "Open order VD-…". */
  label: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <MovingRow
      as="tr"
      onClick={() => router.push(href)}
      className="group/row hover:bg-muted/60 cursor-pointer transition-colors duration-200"
    >
      {children}
      <td className={cn(TD, "pe-5")}>
        <Link
          href={href}
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
          className="text-faint group-hover/row:text-foreground focus-visible:ring-ring grid size-9 place-items-center rounded-[10px] transition-[color,translate] duration-200 outline-none group-hover/row:translate-x-[3px] focus-visible:ring-2 rtl:group-hover/row:-translate-x-[3px]"
        >
          <Icon icon={ArrowRight01Icon} size={18} flip />
        </Link>
      </td>
    </MovingRow>
  );
}

/** A phone row: the title and `end`, a grey line and the badge, and the
 * chevron that says it opens (owner, 2026-12-24). */
export function PhoneRow({
  href,
  title,
  sub,
  end,
  badge,
  lead,
}: {
  href: string;
  title: ReactNode;
  sub: ReactNode;
  end?: ReactNode;
  badge: ReactNode;
  /** A photo or logo before the text. */
  lead?: ReactNode;
}) {
  return (
    <MovingRow as="li" className="border-border border-t first:border-t-0">
      <Link
        href={href}
        className="focus-visible:ring-ring relative flex items-center gap-3 py-3.5 ps-4 pe-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Ripple />
        {lead}
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center justify-between gap-3">
            <b className="truncate text-sm font-semibold">{title}</b>
            {end}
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
    </MovingRow>
  );
}

/** "All users" above a detail page's title, on desktop. */
export function BackLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -ms-1.5 inline-flex h-8 w-max items-center gap-1.5 rounded-lg ps-1.5 pe-2.5 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-2"
    >
      <Icon icon={ArrowLeft01Icon} size={18} flip />
      {children}
    </Link>
  );
}

/** Whether auto-process runs now (the strip's switch). */
export const useAutoOn = () =>
  useAdminSummary().data?.autoProcess.enabled === true;

/** Seconds a job may take before the page checks again itself, and before
 * it asks the server to move on what its job never reached (PRD §8.2). */
const RECHECK_S = 3;
const SWEEP_S = 32;

/** "0:24" until `at`, every second; `null` once it is due. A due item is
 * re-checked without waiting for `queue.updated` (Pusher may be down), and
 * swept if it is still there, so the page never stops on a frozen time. */
function useCountdown(at: string): string | null {
  const now = useNow();
  const queryClient = useQueryClient();
  const left = now === null ? 1 : Math.ceil(Date.parse(at) / 1000) - now;
  const recheck = left <= -RECHECK_S;
  const sweep = left <= -SWEEP_S;
  useEffect(() => {
    if (!recheck) return;
    const done = sweep
      ? api.post("/admin/jobs/sweep").catch(() => undefined)
      : Promise.resolve();
    void done.then(() =>
      queryClient.invalidateQueries({ queryKey: adminKeys.all }),
    );
  }, [recheck, sweep, queryClient]);
  if (now === null) return "\u2007:\u2007\u2007";
  if (left <= 0) return null;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/**
 * The admins' countdown (PRD §4.13; only they see it): "Auto-approval in
 * 0:24", "Next step in 0:24" or "Next in 0:24". `pill` is the board's amber
 * pill with the live dot (card rows); `note` the amber line under a status.
 * Draws nothing while auto-process is off or the item has no timer.
 */
export function AutoTimer({
  at,
  label = "approvalIn",
  variant = "note",
  className,
}: {
  at: string | null;
  label?: "approvalIn" | "stepIn" | "nextIn";
  variant?: "pill" | "note";
  className?: string;
}) {
  const on = useAutoOn();
  if (!on || !at) return null;
  return (
    <Countdown at={at} label={label} variant={variant} className={className} />
  );
}

function Countdown({
  at,
  label,
  variant,
  className,
}: {
  at: string;
  label: "approvalIn" | "stepIn" | "nextIn";
  variant: "pill" | "note";
  className?: string;
}) {
  const t = useT("admin.auto");
  const locale = useLocale() as Locale;
  const time = useCountdown(at);
  // Its time came: it is moving on now, not stuck at 0:00. The digits roll
  // as every timer's do (PRD §14.1).
  const text =
    time === null
      ? t(label === "approvalIn" ? "approving" : "movingNow")
      : t.rich(label, {
          time,
          t: () => <RollingText text={localizeDigits(time, locale)} />,
        });
  if (variant === "note") {
    return (
      <small
        role="timer"
        className={cn(
          "text-wait-text block truncate text-xs font-medium tabular-nums",
          className,
        )}
      >
        {text}
      </small>
    );
  }
  return (
    <span
      role="timer"
      className={cn(
        "pill-center bg-wait/10 text-wait-text h-[26px] shrink-0 gap-[7px] rounded-full px-2.5 text-xs font-semibold whitespace-nowrap tabular-nums",
        className,
      )}
    >
      <span
        aria-hidden
        className="bg-brand size-2 shrink-0 animate-[dot-pulse_1.6s_ease-out_infinite] rounded-full motion-reduce:animate-none"
      />
      {text}
    </span>
  );
}

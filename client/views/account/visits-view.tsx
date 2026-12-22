"use client";

import {
  Cancel01Icon,
  Clock01Icon,
  Delete02Icon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLocale } from "next-intl";
import { toast } from "sonner";

import { EmptyState } from "~/components/empty-state";
import { Swap } from "~/components/swap";
import { Link } from "~/i18n/navigation";
import type { Locale } from "~/i18n/routing";
import { useT } from "~/i18n/use-t";
import { formatDayMonth, isDayBefore, isSameDay } from "~/lib/dates";
import { cn } from "~/lib/utils";
import {
  ProductCard,
  ProductCardSkeleton,
} from "~/modules/products/components/product-card";
import { byDay } from "~/modules/visits/days";
import { useRemoveVisits, useVisits } from "~/modules/visits/queries";
import type { Visit } from "~/modules/visits/types";
import { Button, buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";
import { Skeleton } from "~/ui/skeleton";
import { PanelPage } from "~/widgets/account-shell/panel-page";

const GRID =
  "bg-border mx-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl p-px md:mx-0 md:grid-cols-4 md:rounded-2xl";
const DAY =
  "text-muted-foreground px-4 pt-4 pb-2.5 text-sm font-semibold md:px-0 md:pt-1";
// What the server keeps (PRD §3.18).
const LIMITS = { days: 7, count: 20 };
const EASE = [0.2, 0.8, 0.2, 1] as const;

/**
 * Recent visits (PRD §12.6, boards `AccountVisits`, `MobileAccountVisits`):
 * product cards grouped by day (Today / Yesterday / a date), a "Remove" strip
 * under each card and "Clear all". The server keeps 7 days, 20 at most.
 */
export function VisitsView() {
  const t = useT("account.visits");
  const ts = useT("shell");
  const query = useVisits();
  const remove = useRemoveVisits();
  const visits = query.data ?? [];
  const state = query.isError
    ? "error"
    : query.isPending
      ? "loading"
      : visits.length
        ? "ready"
        : "empty";
  const clearAll = () =>
    !remove.isPending &&
    remove.mutate(undefined, { onSuccess: () => toast.success(t("cleared")) });

  return (
    <PanelPage
      title={ts("visits")}
      action={
        state === "ready" && (
          <Button variant="icon" aria-label={t("clearAll")} onClick={clearAll}>
            <Icon icon={Delete02Icon} />
          </Button>
        )
      }
      heading={
        <div className="flex min-h-11 items-center justify-between gap-4 max-md:hidden">
          <div>
            <h1 className="text-[26px] font-bold">{ts("visits")}</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("subtitle", LIMITS)}
            </p>
          </div>
          {state === "ready" && (
            <Button
              variant="secondary"
              loading={remove.isPending && remove.variables === undefined}
              onClick={clearAll}
            >
              <Icon icon={Delete02Icon} size={18} />
              {t("clear")}
            </Button>
          )}
        </div>
      }
    >
      <Swap id={state}>
        {state === "loading" && <VisitsSkeleton />}
        {state === "error" && (
          <EmptyState
            icon={Clock01Icon}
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
            icon={Clock01Icon}
            title={t("empty")}
            description={t("emptyText", LIMITS)}
            action={
              <Link href="/products" className={buttonVariants()}>
                {t("browse")}
              </Link>
            }
          />
        )}
        {state === "ready" && <Days visits={visits} />}
      </Swap>
    </PanelPage>
  );
}

function Days({ visits }: { visits: Visit[] }) {
  const t = useT("account.visits");
  const tt = useT("common.time");
  const locale = useLocale() as Locale;
  const reduce = useReducedMotion();
  const remove = useRemoveVisits();
  const now = new Date();
  const dayName = (day: Date) =>
    isSameDay(day, now)
      ? t("today")
      : isDayBefore(day, now)
        ? tt("yesterday")
        : formatDayMonth(day.toISOString(), locale);

  return (
    <div className="flex flex-col md:mt-3 md:gap-4">
      {byDay(visits).map(([day, items]) => {
        // White cells fill the last row on both grids (2 and 4 columns).
        const fill = (cols: number) => (cols - (items.length % cols)) % cols;
        const name = dayName(day);
        return (
          <section key={day.toDateString()} aria-label={name}>
            <h2 className={DAY}>{name}</h2>
            <div className={GRID}>
              <AnimatePresence initial={false} mode="popLayout">
                {items.map((visit, i) => (
                  <motion.div
                    key={visit.id}
                    layout={!reduce}
                    exit={{ scale: 0.85 }}
                    transition={{ duration: reduce ? 0 : 0.22, ease: EASE }}
                    className="bg-background grid min-w-0 grid-rows-[1fr_auto]"
                  >
                    <ProductCard
                      product={visit}
                      // The frame follows the grid's top corners (2 or 4 columns).
                      className={cn(
                        i === 0 && "rounded-ss-[11px] md:rounded-ss-[15px]",
                        i === 1 && "max-md:rounded-se-[11px]",
                        i === 3 && "md:rounded-se-[15px]",
                      )}
                    />
                    <button
                      type="button"
                      aria-label={t("remove", { title: visit.title })}
                      disabled={remove.isPending}
                      onClick={() =>
                        remove.mutate(visit.id, {
                          onSuccess: () => toast.success(t("removed")),
                        })
                      }
                      className="border-border text-muted-foreground hover:bg-brand-soft hover:text-link focus-visible:ring-ring relative flex h-10 w-full items-center justify-center gap-1.5 overflow-hidden border-t text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
                    >
                      <Ripple />
                      <Icon icon={Cancel01Icon} size={14} />
                      {t("removeShort")}
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {Array.from({ length: Math.max(fill(2), fill(4)) }, (_, i) => (
                <span
                  key={`fill-${i}`}
                  aria-hidden
                  className={cn(
                    "bg-background",
                    i >= fill(2) && "max-md:hidden",
                    i >= fill(4) && "md:hidden",
                  )}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function VisitsSkeleton() {
  return (
    <div aria-hidden className="md:mt-3">
      <div className={DAY}>
        <Skeleton className="h-4 w-16" />
      </div>
      <div className={GRID}>
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className={cn("bg-background", i >= 2 && "max-md:hidden")}
          >
            <ProductCardSkeleton />
            <span className="border-border block h-10 border-t" />
          </div>
        ))}
      </div>
    </div>
  );
}

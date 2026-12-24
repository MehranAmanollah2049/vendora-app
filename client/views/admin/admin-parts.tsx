"use client";

import type { ReactNode } from "react";

import { EmptyState } from "~/components/empty-state";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { type IconSvgElement } from "~/ui/icon";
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

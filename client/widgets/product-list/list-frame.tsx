"use client";

import { FilterHorizontalIcon, Search01Icon } from "@hugeicons/core-free-icons";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { Breadcrumb } from "~/components/breadcrumb";
import { Collapse } from "~/components/collapse";
import { CountPill } from "~/components/filter-controls";
import { useHydrated } from "~/hooks/use-hydrated";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import { Button } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { Skeleton } from "~/ui/skeleton";
import { BackButton } from "~/widgets/phone-bars/back-button";
import { SearchBox } from "~/widgets/search/search-box";

import { LIST_ID } from "./scroll-to-list";

export function SidebarHeader({
  count,
  children,
}: {
  count: number;
  children?: ReactNode;
}) {
  const t = useT("filters");
  return (
    <div className="border-border flex h-11 items-center gap-2 border-b">
      <Icon icon={FilterHorizontalIcon} size={18} />
      <h2 className="text-[17px] font-bold ltr:tracking-[-0.02em]">
        {t("title")}
      </h2>
      <CountPill count={count} />
      <span className="ms-auto">{children}</span>
    </div>
  );
}

/** Category, brand and price, as they open. */
export function SidebarSkeleton() {
  return (
    <div aria-hidden>
      {[7, 6, 2].map((rows) => (
        <div
          key={rows}
          className="border-border flex flex-col gap-4 border-b pt-4 pb-5"
        >
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-[18px]" />
            <Skeleton className="h-3.5 w-24" />
          </div>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex h-5 items-center gap-2.5">
              <Skeleton className="size-5" />
              <Skeleton className={i % 2 ? "h-3 w-24" : "h-3 w-32"} />
              <Skeleton className="ms-auto h-3 w-6" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** "Clear all", only while something is on. */
export function ClearAll({
  show,
  onClick,
}: {
  show: boolean;
  onClick: () => void;
}) {
  const t = useT("filters");
  return (
    <Collapse show={show}>
      <button
        type="button"
        onClick={onClick}
        className="text-link hover:text-link-hover focus-visible:ring-ring h-[30px] rounded-md px-1 text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        {t("clearAll")}
      </button>
    </Collapse>
  );
}

export const SortPillsSkeleton = ({ count }: { count: number }) => (
  <div className="border-border flex h-[47px] items-center gap-2 overflow-hidden border-b pb-3">
    {Array.from({ length: count }, (_, i) => (
      <Skeleton key={i} className="h-[34px] w-24 shrink-0 rounded-full" />
    ))}
  </div>
);

export const PhoneChipsSkeleton = () => (
  <div className="flex gap-2 overflow-hidden px-4 pb-3">
    {Array.from({ length: 3 }, (_, i) => (
      <Skeleton key={i} className="h-8 w-28 shrink-0 rounded-full" />
    ))}
  </div>
);

/** The page of a list (PRD §12.3): the phone's bar with the filter and sort
 * buttons, the desktop sidebar, the title row, and the list. */
export function ListFrame({
  title,
  parents,
  crumb,
  back = "/",
  header,
  field,
  searching = false,
  toolbarOnTop = !header,
  count,
  pills,
  sheet,
  phoneChips,
  sidebar,
  chips,
  panel = (list) => list,
  children,
}: {
  title: ReactNode;
  /** The categories above, in the breadcrumb. */
  parents?: { href: string; name: string }[];
  /** In the breadcrumb, instead of the title. */
  crumb?: ReactNode;
  /** Where the phone's back arrow goes. */
  back?: string;
  /** Above the list, with the page's main heading. */
  header?: ReactNode;
  /** The list's own search field, instead of the whole shop's in the bar.
   * With a `header`, the phone's bar opens it from a button. */
  field?: ReactNode;
  /** Something is searched for, so the phone's bar shows the field. */
  searching?: boolean;
  /** On phones, the filter and sort buttons in the page's bar; otherwise they
   * are between the header and the list. */
  toolbarOnTop?: boolean;
  count: ReactNode;
  /** The sorts on desktop; the filter and sort buttons on phones. */
  pills: ReactNode;
  sheet: ReactNode;
  /** The active filters, and the desktop filters themselves. */
  phoneChips: ReactNode;
  sidebar: ReactNode;
  chips?: ReactNode;
  /** Puts what is under the header in a tab of it. */
  panel?: (list: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  const t = useT("list");
  const hydrated = useHydrated();
  const bar = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);
  const inBar = field && header;
  const open = Boolean(inBar) && (opened || searching);
  const Title = header ? "h2" : "h1";
  const toolbar = (
    <>
      {field && !inBar && <div className="px-4 pt-0.5 pb-3">{field}</div>}
      <div className="flex gap-2 px-4 pb-2.5">{sheet}</div>
      {phoneChips}
    </>
  );
  return (
    <>
      <div
        ref={bar}
        className="bg-background border-border sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] md:hidden"
      >
        <div className="flex h-14 items-center gap-1 px-2">
          <BackButton href={back} />
          {header ? (
            // The header below says it as the heading.
            <div
              aria-hidden
              className="font-display min-w-0 flex-1 truncate text-[17px] font-bold"
            >
              {crumb}
            </div>
          ) : (
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">
              {title}
            </h1>
          )}
          {!field && <SearchBox as="icon" full />}
          {inBar && (
            <Button
              variant="icon"
              disabled={!hydrated || searching}
              aria-label={t("search")}
              aria-expanded={open}
              onClick={() => {
                // Rendered within the tap, or phones don't open the keyboard.
                flushSync(() => setOpened(!opened));
                bar.current?.querySelector("input")?.focus();
              }}
            >
              <Icon icon={Search01Icon} size={20} />
            </Button>
          )}
        </div>
        {inBar && (
          <Collapse show={open}>
            <div className="px-4 pb-2.5">{field}</div>
          </Collapse>
        )}
        {toolbarOnTop && toolbar}
      </div>
      <div
        className={cn(
          "mx-auto flex w-full max-w-[1320px] flex-col gap-[18px] px-4 md:px-6 md:pt-[18px]",
          header ? "pt-4 md:pb-3" : "max-md:hidden",
        )}
      >
        <div className="max-md:hidden">
          <Breadcrumb parents={parents} page={crumb ?? title} />
        </div>
        {header}
      </div>
      {panel(
        <div
          id={header ? LIST_ID : undefined}
          style={{ "--bar": open ? "111px" : "57px" } as CSSProperties}
          // Below the phone's bar, with or without the toolbar in it.
          className={cn(
            "md:scroll-mt-0",
            toolbarOnTop
              ? "max-md:scroll-mt-[calc(151px+env(safe-area-inset-top))]"
              : "max-md:scroll-mt-[calc(var(--bar)+env(safe-area-inset-top))]",
          )}
        >
          {!toolbarOnTop && (
            <div className="bg-background border-border sticky top-[calc(var(--bar)+env(safe-area-inset-top))] z-20 border-b pt-4 md:hidden">
              {toolbar}
            </div>
          )}
          <div className="mx-auto flex w-full max-w-[1320px] items-start gap-8 px-4 pt-3 md:px-6 md:pt-[18px] md:pb-14">
            <aside className="w-68 shrink-0 max-md:hidden">{sidebar}</aside>
            <div className="flex min-w-0 flex-1 flex-col gap-2 md:gap-3.5">
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    "flex min-w-0 flex-1 items-baseline gap-3 md:h-8",
                    // On the middle of the field.
                    field && "md:my-[3px]",
                  )}
                >
                  <Title className="min-w-0 truncate text-2xl leading-8 font-bold max-md:hidden ltr:tracking-[-0.03em]">
                    {title}
                  </Title>
                  <div className="text-muted-foreground flex h-5 shrink-0 items-center text-[13px] md:text-sm">
                    {count}
                  </div>
                </div>
                {field && (
                  <div className="w-75 shrink-0 max-md:hidden">{field}</div>
                )}
              </div>
              <div className="max-md:hidden">{pills}</div>
              <div>
                <div className="max-md:hidden">{chips}</div>
                {children}
              </div>
            </div>
          </div>
        </div>,
      )}
    </>
  );
}

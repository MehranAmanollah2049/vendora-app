import type { ReactNode } from "react";

import { Skeleton } from "~/ui/skeleton";

// Shared by the Profile & security panels (PRD §12.6).

export const LABEL = "text-sm font-semibold";
/** A white panel on desktop; on phones a full-width section under an 8px
 * grey band, like the other panel pages. */
export const PANEL =
  "bg-background md:border-border min-w-0 max-md:border-t-8 max-md:border-muted max-md:first:border-t-0 md:rounded-2xl md:border";
/** One settings row: rows are split by hairlines, never boxed. */
export const ROW =
  "border-border flex min-w-0 items-center gap-3 border-t px-4 py-3.5 first:border-t-0 md:gap-4 md:px-5 md:py-4";
export const TILE =
  "bg-muted grid size-10 shrink-0 place-items-center rounded-xl";
export const ACTION = "h-[34px] shrink-0";
/** Rows that load after the email row: a hairline above them. */
export const LATER = "border-border flex flex-col border-t";

/** A settings row: icon tile, title and value, one action. */
export function Row({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className={ROW}>
      <span className={TILE}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          {title}
        </span>
        <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[13px] md:text-sm">
          {children}
        </span>
      </span>
      {action}
    </li>
  );
}

export function RowSkeleton() {
  return (
    <li className={ROW} aria-hidden>
      <Skeleton className="size-10 rounded-xl" />
      <span className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-3 w-36" />
      </span>
      <Skeleton className="h-[34px] w-20 rounded-lg" />
    </li>
  );
}

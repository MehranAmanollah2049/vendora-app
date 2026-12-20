import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { Icon, type IconSvgElement } from "~/ui/icon";

/** A row of `Fact`s: a grid on desktop, where the page says how many columns,
 * and on phones a row that scrolls to the screen's edges. `relative`: it holds
 * screen-reader text, which would widen the page. */
export const FACTS =
  "relative flex gap-2 max-md:-mx-4 max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:[scrollbar-width:none] max-md:overflow-x-auto max-md:px-4 md:grid md:gap-3";
export const FACT =
  "rounded-[14px] max-md:w-[140px] max-md:shrink-0 max-md:snap-start";

/** A grey tile in a `<dl>`: what it is, the value, and a line about it. */
export function Fact({
  icon,
  iconClassName = "text-faint",
  label,
  note,
  className,
  children,
}: {
  icon: IconSvgElement;
  iconClassName?: string;
  label: string;
  note: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        FACT,
        "bg-muted flex min-w-0 flex-col gap-1.5 px-4 pt-3.5 pb-[15px]",
        className,
      )}
    >
      <dt className="text-muted-foreground flex items-center gap-1.5 text-xs md:text-[13px]">
        <Icon icon={icon} size={15} className={iconClassName} />
        {label}
      </dt>
      <dd className="font-display text-xl leading-[1.1] font-bold md:text-2xl ltr:tracking-[-0.02em]">
        {children}
      </dd>
      <dd className="text-muted-foreground truncate text-xs md:text-[13px]">
        {note}
      </dd>
    </div>
  );
}

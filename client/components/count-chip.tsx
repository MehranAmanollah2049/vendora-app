"use client";

import type { ReactNode } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { Ripple } from "~/ui/ripple";

import { AnimatedNumber } from "./animated-number";

/** A category with how much is in it, as a toggle (PRD §12.13). */
export function CountChip({
  count,
  on,
  onClick,
  children,
}: {
  count: number;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const hydrated = useHydrated();
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={!hydrated}
      onClick={onClick}
      className="group/chip border-border bg-background hover:border-faint disabled:text-faint aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground focus-visible:ring-ring relative inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] leading-none font-medium whitespace-nowrap transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
    >
      <Ripple />
      {children}
      <AnimatedNumber
        value={count}
        className="text-faint group-aria-pressed/chip:text-primary-foreground/65 font-normal transition-colors duration-200"
      />
    </button>
  );
}

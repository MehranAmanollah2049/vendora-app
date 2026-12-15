import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

/** What the dot means (PRD §14.6): good/done, in progress, waiting or
 * timed, problem, off. */
export type StatusTone = "ok" | "progress" | "wait" | "danger" | "off";

const DOT: Record<StatusTone, string> = {
  ok: "text-ok",
  progress: "text-progress",
  wait: "text-wait",
  danger: "text-danger",
  off: "text-off",
};

/**
 * The outlined dot pill used for every status (approved 2026-12-14): white,
 * grey hairline, dark text; only the 7px dot carries the meaning. `live`
 * pulses the dot on the step that is happening now. `sm` is the 20px inline
 * badge (Buyer, Official).
 */
export function StatusBadge({
  tone,
  live = false,
  size = "md",
  className,
  children,
}: {
  tone: StatusTone;
  live?: boolean;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "pill-center border-badge-border bg-background text-badge-text shrink-0 gap-1.5 rounded-full border font-semibold whitespace-nowrap",
        size === "md" ? "h-6 px-2.5 text-xs" : "h-5 px-2 text-[11px]",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-[7px] shrink-0 rounded-full bg-current transition-colors duration-300",
          DOT[tone],
          live &&
            "animate-[dot-pulse_1.6s_ease-out_infinite] motion-reduce:animate-none",
        )}
      />
      {children}
    </span>
  );
}

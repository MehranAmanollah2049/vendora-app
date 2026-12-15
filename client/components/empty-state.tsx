"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { Icon, type IconSvgElement } from "~/ui/icon";

/**
 * What every list, table and panel shows with nothing in it (PRD §14.6):
 * an icon tile with a dashed halo and a small red dot, a title saying what
 * is missing, one help line, and at most one next-step button. `sm` is the
 * variant inside cards and tables. Word "nothing yet" and "nothing
 * matches" differently.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  size = "md",
  className,
}: {
  icon: IconSvgElement;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  size?: "sm" | "md";
  className?: string;
}) {
  const md = size === "md";
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className={cn(
        "flex flex-col items-center text-center",
        md ? "gap-4 px-6 py-14" : "gap-3 px-4 py-8",
        className,
      )}
    >
      <span
        className={cn(
          "relative grid place-items-center",
          md ? "size-[88px]" : "size-16",
        )}
      >
        <span
          aria-hidden
          className="border-border absolute -inset-2 rounded-[24px] border border-dashed"
        />
        <span
          className={cn(
            "text-foreground shadow-float from-background to-muted relative grid size-full place-items-center bg-linear-to-b",
            md ? "rounded-[20px]" : "rounded-2xl",
          )}
        >
          <Icon icon={icon} size={md ? 32 : 26} />
        </span>
        <span
          aria-hidden
          className="bg-brand ring-background absolute end-0 top-0 size-2.5 rounded-full ring-2"
        />
      </span>
      <div className="flex flex-col items-center gap-1.5">
        <p
          className={cn(
            "font-display text-foreground font-bold",
            md ? "text-lg" : "text-base",
          )}
        >
          {title}
        </p>
        {description && (
          <p className="text-muted-foreground max-w-[360px] text-sm leading-5">
            {description}
          </p>
        )}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </motion.div>
  );
}

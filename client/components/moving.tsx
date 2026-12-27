"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

/** A list item that comes, goes and slides over without a jump (PRD §14.1).
 * Inside an `AnimatePresence` in `popLayout` mode, with its own `key`. */
export function Moving({
  as = "li",
  className = "shrink-0",
  children,
}: {
  /** `div` for a grid's cards. */
  as?: "li" | "div";
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const Tag = as === "li" ? motion.li : motion.div;
  return (
    <Tag
      layout={reduce ? false : "position"}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      exit={{ scale: 0 }}
      transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className={className}
    >
      {children}
    </Tag>
  );
}

/** A row of a vertical list that opens and closes its height and slides to
 * its new place when the order changes (PRD §14.1). Inside an
 * `AnimatePresence initial={false}`, keyed by what the row stands for (not
 * by a per-request id), so a row that stays stays still. A table row can't
 * shrink below its content, so a `tr` wipes in and out from the top instead. */
export function MovingRow({
  as = "div",
  children,
  className,
  ...props
}: {
  as?: "div" | "li" | "tr";
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const reduce = useReducedMotion();
  const Tag = MOTION[as];
  const tr = as === "tr";
  return (
    <Tag
      {...props}
      layout={reduce ? false : "position"}
      initial={tr ? { clipPath: "inset(0 0 100% 0)" } : { height: 0 }}
      animate={tr ? { clipPath: "inset(0 0 0% 0)" } : { height: "auto" }}
      exit={tr ? { clipPath: "inset(0 0 100% 0)" } : { height: 0 }}
      transition={{ duration: reduce ? 0 : 0.25, ease: [0.2, 0.8, 0.2, 1] }}
      // `clip` with a margin: focus rings still show.
      className={cn(
        !tr && "overflow-clip [overflow-clip-margin:4px]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
const MOTION = { div: motion.div, li: motion.li, tr: motion.tr };

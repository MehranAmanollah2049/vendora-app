"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

/** Opens and closes its content's height, so nothing around it jumps (PRD
 * §14.1). The content stays until the closing ends. */
export function Collapse({
  show,
  className,
  soft = false,
  children,
}: {
  show: boolean;
  /** A big block opening on its own: longer, and starting slow so its
   * first frame never reads as a jump. */
  soft?: boolean;
  /** Its own box's, as a flex item (an order). */
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0 }}
          animate={{ height: "auto" }}
          exit={{ height: 0 }}
          transition={{
            duration: reduce ? 0 : soft ? 0.35 : 0.2,
            ease: soft ? [0.4, 0, 0.2, 1] : [0.2, 0.8, 0.2, 1],
          }}
          className={cn("overflow-hidden", className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

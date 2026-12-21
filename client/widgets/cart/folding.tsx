"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** A part of the cart that opens and folds away, so what is under it glides.
 * Inside an `AnimatePresence`, with its own `key`. */
export function Folding({
  as = "div",
  className,
  children,
}: {
  as?: "div" | "li";
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const Tag = as === "li" ? motion.li : motion.div;
  return (
    <Tag
      initial={{ height: 0 }}
      animate={{ height: "auto" }}
      exit={{ height: 0 }}
      transition={{ duration: reduce ? 0 : 0.3, ease: [0.2, 0.8, 0.2, 1] }}
      className="overflow-hidden"
    >
      <div className={className}>{children}</div>
    </Tag>
  );
}

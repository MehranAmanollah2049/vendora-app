"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** A list item that comes, goes and slides over without a jump (PRD §14.1).
 * Inside an `AnimatePresence` in `popLayout` mode, with its own `key`. */
export function Moving({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      layout={reduce ? false : "position"}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      exit={{ scale: 0 }}
      transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="shrink-0"
    >
      {children}
    </motion.li>
  );
}

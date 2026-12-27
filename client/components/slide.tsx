"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

import { Glide } from "./glide";

/** Puts new content in place of the old when `id` changes: the old slides
 * up and out, the new one in from below, inside a clipped box that glides to
 * the new size (PRD §14.1). Same `id`, nothing moves. No fade: it reads as a
 * blink (owner, 2026-12-27). */
export function Slide({
  id,
  className,
  frameClassName,
  children,
}: {
  id: string;
  /** Lays out the content. */
  className?: string;
  /** Places the clipped box in its parent. */
  frameClassName?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <Glide on={id} className={cn("overflow-clip", frameClassName)}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div
          key={id}
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "-100%" }}
          transition={{ duration: reduce ? 0 : 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          className={className}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </Glide>
  );
}

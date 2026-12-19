"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "~/lib/utils";

const SECONDS = 0.3;

/**
 * Crossfades its content whenever `id` changes: a skeleton into its data, one
 * page of results into the next (PRD §14.1). The box glides from the old size
 * to the new one, so nothing around it jumps. Nothing plays on first render.
 * `className` lays out the content.
 */
export function Swap({
  id,
  className,
  children,
}: {
  id: string | number;
  className?: string;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const size = useRef<{ width: number; height: number }>(null);

  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      size.current = entry!.contentRect;
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  // The old content is out of the flow by now, so the box has its new size;
  // the observer reports after this, so `size` still holds the old one.
  useLayoutEffect(() => {
    const from = size.current;
    if (!from || !box.current || reduce) return;
    const to = box.current.getBoundingClientRect();
    if (
      Math.abs(from.width - to.width) < 1 &&
      Math.abs(from.height - to.height) < 1
    )
      return;
    const px = ({ width, height }: { width: number; height: number }) => ({
      width: `${width}px`,
      height: `${height}px`,
      // The new content is full size at once; don't let it cover neighbours.
      overflow: "clip",
    });
    const glide = box.current.animate([px(from), px(to)], {
      duration: SECONDS * 1000,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
    return () => glide.cancel();
  }, [id, reduce]);

  return (
    <div ref={box} className={cn("relative", className)}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.div
          key={id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : SECONDS }}
          className={className}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

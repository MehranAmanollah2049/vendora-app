"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "~/lib/utils";

/** When `on` changes, its box glides from the old size to the new one, so
 * nothing around it jumps (PRD §14.1). The content itself is there at once.
 * Nothing plays on first render. */
export function Glide({
  on,
  className,
  children,
}: {
  on: string | number;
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

  // The observer reports after this, so `size` still holds the old one.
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
      duration: 200,
      easing: "cubic-bezier(.2,.8,.2,1)",
    });
    return () => glide.cancel();
  }, [on, reduce]);

  return (
    <div ref={box} className={cn("relative", className)}>
      {children}
    </div>
  );
}

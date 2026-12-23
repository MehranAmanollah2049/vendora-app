"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { Glide } from "./glide";

/** How the new content comes in: quick enough not to feel slow, long enough
 * that a skeleton that was up for a moment doesn't flash (owner, 2026-12-23). */
export const FADE_IN = { duration: 220, easing: "cubic-bezier(0.2,0.8,0.2,1)" };

/** Fades `node` in from transparent, once per change of `on`, never on the
 * first render: what is already there (cached data) shows at once. */
export function useFadeIn<T extends HTMLElement>(on: unknown, skip = false) {
  const reduce = useReducedMotion();
  const node = useRef<T>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current || skip || reduce || !node.current?.animate) return;
    node.current.animate([{ opacity: 0 }, { opacity: 1 }], FADE_IN);
  }, [on, skip, reduce]);
  useEffect(() => {
    first.current = false;
  }, []);
  return node;
}

/**
 * Puts new content in place of the old whenever `id` changes: a skeleton's
 * data, another tab. The old content leaves at once (two copies on screen
 * look slow, owner 2026-12-19); the new one fades in and the box glides to
 * its new size, so a fast load never snaps (owner, 2026-12-23). `className`
 * lays out the content.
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
  const inner = useFadeIn<HTMLDivElement>(id);
  return (
    <Glide on={id} className={className}>
      <div key={id} ref={inner} className={className}>
        {children}
      </div>
    </Glide>
  );
}

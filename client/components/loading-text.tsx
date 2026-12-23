"use client";

import { cn } from "~/lib/utils";

import { useFadeIn } from "./swap";

/** Text that may still be loading: an inline skeleton about its size (a
 * span, so it fits in a heading or a line), never a blank gap; the text fades
 * in when it arrives (owner, 2026-12-23). `className` sizes the skeleton. */
export function LoadingText({
  text,
  className,
}: {
  text: string | null | undefined;
  className?: string;
}) {
  const loaded = text != null;
  const node = useFadeIn<HTMLSpanElement>(loaded, !loaded);
  if (loaded) return <span ref={node}>{text}</span>;
  return (
    <span
      ref={node}
      aria-hidden
      className={cn(
        "skeleton inline-block h-[0.85em] w-32 max-w-full rounded-md align-[-0.05em]",
        className,
      )}
    />
  );
}

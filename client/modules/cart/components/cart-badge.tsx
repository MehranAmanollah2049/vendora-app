"use client";

import { AnimatedNumber } from "~/components/animated-number";
import { cn } from "~/lib/utils";

import { badgeCount, useCart } from "../queries";

/** The red count on a cart icon; it pops in and out with the first and the
 * last item. The link around it says the number in words. */
export function CartBadge({ className }: { className?: string }) {
  const count = badgeCount(useCart().cart);
  return (
    <span
      aria-hidden
      className={cn(
        "bg-brand text-brand-foreground ring-background pill-center absolute h-4 min-w-4 rounded-full px-1 text-[10px] font-bold ring-2 transition-[scale] duration-300 motion-reduce:transition-none",
        count === 0 && "scale-0",
        className,
      )}
    >
      <AnimatedNumber value={count} />
    </span>
  );
}

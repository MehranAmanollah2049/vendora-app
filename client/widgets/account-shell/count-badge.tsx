import { AnimatedNumber } from "~/components/animated-number";
import { cn } from "~/lib/utils";

/** A red count bubble in the panel nav; it pops out at 0. Decorative: the
 * page it sits on says the number. */
export function CountBadge({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-brand text-brand-foreground pill-center h-5 min-w-5 shrink-0 rounded-full px-1.5 text-[11px] font-bold transition-[scale] duration-300 motion-reduce:transition-none",
        count === 0 && "scale-0",
        className,
      )}
    >
      <AnimatedNumber value={count} />
    </span>
  );
}

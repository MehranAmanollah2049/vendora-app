import { cn } from "~/lib/utils";

import { AnimatedNumber } from "./animated-number";

/** A number that may still be loading: a skeleton about its size, inline (a
 * span, so it fits inside text), then the number counting up. `onDark`: on
 * the black wallet cards. */
export function LoadingNumber({
  value,
  money,
  onDark,
  className,
}: {
  value: number | undefined;
  money?: boolean;
  onDark?: boolean;
  /** The skeleton's size. */
  className?: string;
}) {
  if (value !== undefined)
    return <AnimatedNumber value={value} money={money} />;
  return (
    <span
      aria-hidden
      className={cn(
        "skeleton inline-block h-[0.85em] w-[4em] rounded-md align-[-0.05em]",
        onDark &&
          "[--skeleton-shine:rgb(255_255_255/0.2)] [--skeleton:rgb(255_255_255/0.12)]",
        className,
      )}
    />
  );
}

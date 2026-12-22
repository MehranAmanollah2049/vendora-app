import { cn } from "~/lib/utils";
import { Spinner } from "~/ui/spinner";

/** A small spinner beside what is being loaded again (a count, a title)
 * while the old results stay on screen. Its space is always kept, so
 * nothing moves when it shows. The top bar is for page navigations only
 * (owner, 2026-12-22). */
export function BusyMark({
  on,
  size = 14,
  className,
}: {
  on: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <Spinner
      size={size}
      idle={!on}
      className={cn(
        "text-faint transition-opacity duration-200",
        !on && "opacity-0",
        className,
      )}
    />
  );
}

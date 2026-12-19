import { cn } from "~/lib/utils";

/**
 * The app's one spinner, as in inventory-app (PRD §14.1): an open arc that
 * turns, in the text's color. The gap is part of the path, so it never draws
 * as a closed ring. `idle` pauses it, for a spinner that stays mounted to
 * fade in and out.
 */
export function Spinner({
  size = 20,
  idle = false,
  className,
}: {
  size?: number;
  idle?: boolean;
  className?: string;
}) {
  return (
    <svg
      data-slot="spinner"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden
      className={cn(
        "shrink-0 animate-spin",
        idle && "[animation-play-state:paused]",
        className,
      )}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

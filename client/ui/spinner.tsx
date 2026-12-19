import { cn } from "~/lib/utils";

/**
 * The app's one spinner (PRD §14.1): a faint ring with a round-ended arc
 * that stretches and shrinks as it turns, in the text's color. `idle` pauses
 * it, for a spinner that stays mounted to fade in and out.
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
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-hidden
      className={cn("spinner shrink-0", idle && "is-idle", className)}
    >
      <circle cx="12" cy="12" r="9.5" className="opacity-15" />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        pathLength="100"
        className="spinner-arc"
      />
    </svg>
  );
}

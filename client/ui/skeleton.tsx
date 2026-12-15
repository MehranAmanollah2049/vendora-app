import { cn } from "~/lib/utils";

/**
 * Starts the sweep on the page's clock, so every skeleton shimmers in step
 * and one that remounts carries on mid-sweep instead of restarting. Runs
 * before paint; adds nothing to the markup (as inventory-app).
 */
function syncSweep(element: HTMLDivElement | null) {
  if (!element || typeof element.getAnimations !== "function") return;
  for (const animation of element.getAnimations()) animation.startTime = 0;
}

/** A grey shimmering block shaped like the content it stands for (§14.6). */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      ref={syncSweep}
      data-slot="skeleton"
      aria-hidden
      className={cn("skeleton", className)}
      {...props}
    />
  );
}

export { Skeleton };

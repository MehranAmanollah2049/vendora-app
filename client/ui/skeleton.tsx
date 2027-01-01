import { cn } from "~/lib/utils";

let added: HTMLDivElement[] = [];

/**
 * Starts the sweep on the page's clock, so every skeleton shimmers in step
 * and one that remounts carries on mid-sweep instead of restarting. Runs
 * before paint; adds nothing to the markup (as inventory-app). All that came
 * together go in one batch: one by one, each makes the browser restyle.
 */
function syncSweep(element: HTMLDivElement | null) {
  if (!element || typeof element.getAnimations !== "function") return;
  if (added.push(element) > 1) return;
  queueMicrotask(() => {
    // The sweep runs on its ::after, which only `subtree` includes.
    const animations = added.flatMap((skeleton) =>
      skeleton.getAnimations({ subtree: true }),
    );
    added = [];
    for (const animation of animations) animation.startTime = 0;
  });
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

import { startNavigation } from "~/lib/progress";

/** Every link and `router.push` (Next calls this by its name). */
export const onRouterTransitionStart = startNavigation;

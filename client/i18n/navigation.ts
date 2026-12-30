import { createNavigation } from "next-intl/navigation";

import { pushTypes } from "~/lib/page-slide";

import { routing, stripLocale } from "./routing";

// Locale-aware Link, redirect, usePathname and useRouter (next-intl). A
// language switch must go through this `Link` with `locale`: it also
// rewrites the NEXT_LOCALE cookie, which the proxy would otherwise follow
// back to the previous language (`/` with a `fa` cookie → `/fa`).
const navigation = createNavigation(routing);
export const { Link, redirect, usePathname, getPathname } = navigation;

type Router = ReturnType<typeof navigation.useRouter>;

/** next-intl's router, whose `push` and `replace` to another page slide it
 * in on phones (`lib/page-slide.ts`; links get it from a click listener). */
export function useRouter(): Router {
  const router = navigation.useRouter();
  const slide =
    (go: Router["push"]): Router["push"] =>
    (href, options) =>
      go(href, {
        transitionTypes: pushTypes(
          typeof href !== "string" ||
            new URL(href, location.origin).pathname !==
              stripLocale(location.pathname),
        ),
        ...options,
      });
  return {
    ...router,
    push: slide(router.push),
    replace: slide(router.replace),
  };
}

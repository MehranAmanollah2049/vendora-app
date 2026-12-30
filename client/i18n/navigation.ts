import { createNavigation } from "next-intl/navigation";

import { routing } from "./routing";

// Locale-aware Link, redirect, usePathname and useRouter (next-intl). A
// language switch must go through this `Link` with `locale`: it also
// rewrites the NEXT_LOCALE cookie, which the proxy would otherwise follow
// back to the previous language (`/` with a `fa` cookie → `/fa`).
export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);

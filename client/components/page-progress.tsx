"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { endFirstLoad, endNavigation } from "~/lib/progress";

/** Ends the progress bar (PRD §14.1): of a first visit once the whole page is
 * there and its buttons work, of a navigation once the new page shows. */
export function PageProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(endNavigation, [pathname, search]);
  useEffect(() => {
    if (document.readyState !== "loading") return endFirstLoad();
    document.addEventListener("DOMContentLoaded", endFirstLoad);
    return () => document.removeEventListener("DOMContentLoaded", endFirstLoad);
  }, []);
  return null;
}

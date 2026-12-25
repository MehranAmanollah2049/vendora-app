"use client";

import { useEffect } from "react";

import { usePathname, useRouter } from "~/i18n/navigation";
import { withReturnTo } from "~/modules/auth/return-to";

/** A panel page without a session (a stale cookie got past `proxy.ts`):
 * straight to sign-in and back here after, no sign-in card (owner,
 * 2026-12-25). */
export function AccountGuest() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    router.replace(withReturnTo("/login", pathname + window.location.search));
  }, [router, pathname]);
  return null;
}

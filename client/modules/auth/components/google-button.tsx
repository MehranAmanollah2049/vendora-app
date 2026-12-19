"use client";

import { useLocale } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";

import { GoogleIcon } from "~/components/brand-icons";
import { API_BASE } from "~/lib/api-client";
import { Button } from "~/ui/button";

import { useReturnTo } from "../use-return-to";

/**
 * Leaves for Google through the server's start route: a full page load, not
 * a fetch (PRD §5). The server brings the person back to `returnTo` in this
 * language, or to `/login?error=oauth_failed`.
 */
export function GoogleButton({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const returnTo = useReturnTo();
  const [leaving, setLeaving] = useState(false);

  // The Back button can restore this page as it was: stop the spinner then.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <Button
      type="button"
      variant="secondary"
      loading={leaving}
      icon={<GoogleIcon />}
      onClick={() => {
        if (leaving) return;
        setLeaving(true);
        const query = new URLSearchParams({ locale, returnTo });
        // The API, not a page: the router can't go there.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`${API_BASE}/auth/google?${query.toString()}`);
      }}
    >
      {children}
    </Button>
  );
}

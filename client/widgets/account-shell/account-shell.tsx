"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";

import { usePathname } from "~/i18n/navigation";
import { PERSONAL } from "~/lib/query-client";
import { ByViewer } from "~/modules/auth/components/by-viewer";

import { AccountSidebar } from "./account-sidebar";

/**
 * The user panel frame (PRD §12.6): on desktop the 272px sidebar beside the
 * page, on phones the page alone (the account home is its menu). Guests get
 * `guest`: the proxy keeps them out of the inner pages, so they only see it at
 * `/account` or right after signing out, which never redirects (PRD §13).
 */
/** Every visit to a panel page asks the server again (owner, 2026-12-22):
 * what is cached shows at once, then updates in place. Runs after the page's
 * own queries mounted, so it refetches them. */
export function useFreshPanel() {
  const client = useQueryClient();
  const pathname = usePathname();
  useEffect(() => {
    void client.invalidateQueries(
      { predicate: (q) => q.meta?.personal === PERSONAL.personal },
      { cancelRefetch: false },
    );
  }, [client, pathname]);
}

export function AccountShell({
  guest,
  children,
}: {
  guest: ReactNode;
  children: ReactNode;
}) {
  useFreshPanel();
  return (
    <ByViewer
      className="flex flex-1 flex-col"
      guest={guest}
      member={(user) => (
        <div className="flex flex-1 flex-col md:mx-auto md:grid md:w-full md:max-w-[1320px] md:grid-cols-[272px_minmax(0,1fr)] md:items-start md:gap-6 md:px-6 md:pt-7 md:pb-18">
          <AccountSidebar user={user} className="max-md:hidden" />
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
        </div>
      )}
    />
  );
}

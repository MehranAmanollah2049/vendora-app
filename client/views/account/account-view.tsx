"use client";

import { ByViewer } from "~/modules/auth/components/by-viewer";

import { AccountHome } from "./account-home";
import { DashboardView } from "./dashboard-view";

/** `/account`: the account home on phones, the dashboard on desktop (PRD
 * §12.6). Guests get the sign-in card from the layout. */
export function AccountView() {
  return (
    <>
      <ByViewer
        className="flex flex-1 flex-col md:hidden"
        member={(user) => <AccountHome user={user} />}
      />
      <div className="max-md:hidden">
        <DashboardView />
      </div>
    </>
  );
}

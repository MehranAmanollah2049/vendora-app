"use client";

import { useT } from "~/i18n/use-t";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { PanelPage } from "~/widgets/account-shell/panel-page";

import { AccountHome } from "./account-home";

/** `/account`: the account home on phones, the dashboard on desktop (PRD
 * §12.6). Guests get the sign-in card from the layout. */
export function AccountView() {
  const t = useT("shell");
  return (
    <>
      <ByViewer
        className="flex flex-1 flex-col md:hidden"
        member={(user) => <AccountHome user={user} />}
      />
      <div className="max-md:hidden">
        {/* shortcut: only the title, until the dashboard (8B) is built. */}
        <PanelPage title={t("dashboard")} />
      </div>
    </>
  );
}

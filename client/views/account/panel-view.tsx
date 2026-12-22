"use client";

import type { AccountPage } from "~/config/nav";
import { useT } from "~/i18n/use-t";
import { PanelPage } from "~/widgets/account-shell/panel-page";

/** A user panel page that is only its frame so far.
 * shortcut: title only; each page's task (8B–8L) replaces its route's view. */
export function PanelView({ page }: { page: AccountPage }) {
  const t = useT("shell");
  return <PanelPage title={t(page)} />;
}

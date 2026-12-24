"use client";

import { SecurityLockIcon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { EmptyState } from "~/components/empty-state";
import { ACCOUNT_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { useIsAdmin } from "~/modules/admin/queries";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useChannel } from "~/modules/realtime/use-channel";
import { buttonVariants } from "~/ui/button";
import { useFreshPanel } from "~/widgets/account-shell/account-shell";

import { AdminSidebar } from "./admin-sidebar";

/** Signed in, not an admin: the 403 page (PRD §13). */
function NotAdmin() {
  const t = useT("admin.forbidden");
  return (
    <EmptyState
      icon={SecurityLockIcon}
      title={t("title")}
      description={t("text")}
      className="m-auto"
      action={
        <Link
          href={ACCOUNT_NAV.overview.href}
          className={buttonVariants({ variant: "primary" })}
        >
          {t("action")}
        </Link>
      }
    />
  );
}

/**
 * The admin panel frame (PRD §12.8): the seller panel's (§12.7) with the
 * admin sidebar; on phones the page alone (`/admin` is the menu). The proxy
 * keeps guests out; the server checks the role on every call.
 */
export function AdminShell({
  guest,
  children,
}: {
  guest: ReactNode;
  children: ReactNode;
}) {
  useFreshPanel();
  // Queues, counts and timers stay live on every admin page.
  useChannel(useIsAdmin() ? "private-admins" : null);
  return (
    <ByViewer
      className="flex flex-1 flex-col"
      guest={guest}
      member={(user) =>
        user && user.role !== "admin" ? (
          <NotAdmin />
        ) : (
          <div className="flex flex-1 flex-col md:mx-auto md:grid md:w-full md:max-w-[1320px] md:grid-cols-[272px_minmax(0,1fr)] md:items-start md:gap-6 md:px-6 md:pt-7 md:pb-18">
            <AdminSidebar className="max-md:hidden" />
            <div className="flex min-w-0 flex-1 flex-col">{children}</div>
          </div>
        )
      }
    />
  );
}

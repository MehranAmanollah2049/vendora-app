"use client";

import { InformationCircleIcon, Store01Icon } from "@hugeicons/core-free-icons";
import type { ReactNode } from "react";

import { Collapse } from "~/components/collapse";
import { EmptyState } from "~/components/empty-state";
import { ACCOUNT_NAV } from "~/config/nav";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { ByViewer } from "~/modules/auth/components/by-viewer";
import { useMe } from "~/modules/auth/queries";
import { useChannel } from "~/modules/realtime/use-channel";
import { useSellerSummary } from "~/modules/seller/queries";
import { buttonVariants } from "~/ui/button";
import { Icon } from "~/ui/icon";
import { useFreshPanel } from "~/widgets/account-shell/account-shell";

import { SellerSidebar } from "./seller-sidebar";

/** Signed in without a store: the way to open one. */
function NoStore() {
  const t = useT("seller.noStore");
  return (
    <EmptyState
      icon={Store01Icon}
      title={t("title")}
      description={t("text")}
      className="m-auto"
      action={
        <Link
          href={ACCOUNT_NAV.partner.href}
          className={buttonVariants({ variant: "primary" })}
        >
          {t("action")}
        </Link>
      }
    />
  );
}

/** Over every page while an admin keeps the store suspended (10K); it
 * opens and closes live with `store.updated`. */
function SuspendedNote() {
  const t = useT("seller");
  const suspended = useSellerSummary().data?.store.status === "suspended";
  return (
    <Collapse show={suspended}>
      <p className="bg-brand-soft text-link flex gap-2 rounded-[10px] px-3 py-2.5 text-[13px] leading-[1.45] max-md:mx-4 max-md:mt-3 md:mb-4">
        <Icon
          icon={InformationCircleIcon}
          size={16}
          className="mt-px shrink-0"
        />
        <span className="min-w-0">{t("suspendedNote")}</span>
      </p>
    </Collapse>
  );
}

/**
 * The seller panel frame (PRD §12.7): the user panel's (§12.6) with the store
 * in the 272px sidebar; on phones the page alone (`/seller` is the menu).
 * The proxy keeps guests out; the server checks the store on every call.
 */
export function SellerShell({
  guest,
  children,
}: {
  guest: ReactNode;
  children: ReactNode;
}) {
  useFreshPanel();
  // New and moved shipments show on every seller page as they happen.
  const storeId = useMe().data?.storeId;
  useChannel(storeId ? `private-store-${storeId}` : null);
  return (
    <ByViewer
      className="flex flex-1 flex-col"
      guest={guest}
      member={(user) =>
        user && !user.storeId ? (
          <NoStore />
        ) : (
          <div className="flex flex-1 flex-col md:mx-auto md:grid md:w-full md:max-w-[1320px] md:grid-cols-[272px_minmax(0,1fr)] md:items-start md:gap-6 md:px-6 md:pt-7 md:pb-18">
            <SellerSidebar className="max-md:hidden" />
            <div className="flex min-w-0 flex-1 flex-col">
              <SuspendedNote />
              {children}
            </div>
          </div>
        )
      }
    />
  );
}

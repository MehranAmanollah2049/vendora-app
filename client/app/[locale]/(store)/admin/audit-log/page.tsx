import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminAuditView } from "~/views/admin/audit-view";

export default async function AdminAuditPage({
  params,
}: PageProps<"/[locale]/admin/audit-log">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its filters and pages live in the URL.
    <Suspense>
      <AdminAuditView />
    </Suspense>
  );
}

import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminDashboardView } from "~/views/admin/dashboard-view";

export default async function AdminDashboardPage({
  params,
}: PageProps<"/[locale]/admin/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The 7 / 30 days switch lives in the URL.
    <Suspense>
      <AdminDashboardView />
    </Suspense>
  );
}

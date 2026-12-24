import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminFinanceView } from "~/views/admin/finance-view";

export default async function AdminFinancePage({
  params,
}: PageProps<"/[locale]/admin/finance">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its filters and pages live in the URL.
    <Suspense>
      <AdminFinanceView />
    </Suspense>
  );
}

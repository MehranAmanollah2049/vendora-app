import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerDashboardView } from "~/views/seller/dashboard-view";

export default async function SellerDashboardPage({
  params,
}: PageProps<"/[locale]/seller/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The 7 / 30 days switch lives in the URL.
    <Suspense>
      <SellerDashboardView />
    </Suspense>
  );
}

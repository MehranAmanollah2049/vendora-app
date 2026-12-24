import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { VendoraSellSearchView } from "~/views/admin/vendora-offers-view";

export default async function AdminSellPage({
  params,
}: PageProps<"/[locale]/admin/offers/sell">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The search lives in the URL.
    <Suspense>
      <VendoraSellSearchView />
    </Suspense>
  );
}

import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerEarningsView } from "~/views/seller/earnings-view";

export default async function SellerEarningsPage({
  params,
}: PageProps<"/[locale]/seller/earnings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The ledger tab, the pages and the dialog live in the URL.
    <Suspense>
      <SellerEarningsView />
    </Suspense>
  );
}

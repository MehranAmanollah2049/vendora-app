import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerShipmentsView } from "~/views/seller/shipments-view";

export default async function SellerShipmentsPage({
  params,
}: PageProps<"/[locale]/seller/shipments">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab, search and page live in the URL.
    <Suspense>
      <SellerShipmentsView />
    </Suspense>
  );
}

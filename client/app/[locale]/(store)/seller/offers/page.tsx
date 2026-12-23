import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerOffersView } from "~/views/seller/offers-view";

export default async function SellerOffersPage({
  params,
}: PageProps<"/[locale]/seller/offers">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab, search and page live in the URL.
    <Suspense>
      <SellerOffersView />
    </Suspense>
  );
}

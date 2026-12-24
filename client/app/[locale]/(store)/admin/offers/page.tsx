import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { VendoraOffersView } from "~/views/admin/vendora-offers-view";

export default async function AdminOffersPage({
  params,
}: PageProps<"/[locale]/admin/offers">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab, search and page live in the URL.
    <Suspense>
      <VendoraOffersView />
    </Suspense>
  );
}

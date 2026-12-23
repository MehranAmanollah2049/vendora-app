import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellSearchView } from "~/views/seller/sell-search-view";

export default async function SellPage({
  params,
}: PageProps<"/[locale]/seller/sell">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The search lives in the URL.
    <Suspense>
      <SellSearchView />
    </Suspense>
  );
}

import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerView } from "~/views/seller/seller-view";

export default async function SellerPage({
  params,
}: PageProps<"/[locale]/seller">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The 7 / 30 days switch lives in the URL.
    <Suspense>
      <SellerView />
    </Suspense>
  );
}

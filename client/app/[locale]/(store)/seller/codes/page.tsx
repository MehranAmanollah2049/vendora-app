import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerCodesView } from "~/views/seller/codes-view";

export default async function SellerCodesPage({
  params,
}: PageProps<"/[locale]/seller/codes">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The page lives in the URL.
    <Suspense>
      <SellerCodesView />
    </Suspense>
  );
}

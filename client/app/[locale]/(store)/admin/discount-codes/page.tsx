import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { PlatformCodesView } from "~/views/admin/vendora-offers-view";

export default async function AdminCodesPage({
  params,
}: PageProps<"/[locale]/admin/discount-codes">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The page lives in the URL.
    <Suspense>
      <PlatformCodesView />
    </Suspense>
  );
}

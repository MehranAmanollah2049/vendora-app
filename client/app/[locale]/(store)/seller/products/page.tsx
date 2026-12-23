import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { SellerProductsView } from "~/views/seller/products-view";

export default async function SellerProductsPage({
  params,
}: PageProps<"/[locale]/seller/products">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab and page live in the URL.
    <Suspense>
      <SellerProductsView />
    </Suspense>
  );
}

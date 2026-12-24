import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminProductsView } from "~/views/admin/products-view";

export default async function AdminProductsPage({
  params,
}: PageProps<"/[locale]/admin/products">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab and page live in the URL.
    <Suspense>
      <AdminProductsView />
    </Suspense>
  );
}

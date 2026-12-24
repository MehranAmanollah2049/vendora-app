import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminStoresView } from "~/views/admin/stores-view";

export default async function AdminStoresPage({
  params,
}: PageProps<"/[locale]/admin/stores">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab and page live in the URL.
    <Suspense>
      <AdminStoresView />
    </Suspense>
  );
}

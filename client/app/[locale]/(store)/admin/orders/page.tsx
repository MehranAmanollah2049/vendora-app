import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminOrdersView } from "~/views/admin/orders-view";

export default async function AdminOrdersPage({
  params,
}: PageProps<"/[locale]/admin/orders">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab, search, store and page live in the URL.
    <Suspense>
      <AdminOrdersView />
    </Suspense>
  );
}

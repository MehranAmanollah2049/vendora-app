import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { OrdersView } from "~/views/account/orders-view";

export default async function AccountOrdersPage({
  params,
}: PageProps<"/[locale]/account/orders">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its tab, search and page live in the URL, read in the browser.
    <Suspense>
      <OrdersView />
    </Suspense>
  );
}

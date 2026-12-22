import { setRequestLocale } from "next-intl/server";

import { OrdersView } from "~/views/account/orders-view";

export default async function AccountOrdersPage({
  params,
}: PageProps<"/[locale]/account/orders">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <OrdersView />;
}

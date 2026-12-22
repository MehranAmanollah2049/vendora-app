import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountOrdersPage({
  params,
}: PageProps<"/[locale]/account/orders">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="orders" />;
}

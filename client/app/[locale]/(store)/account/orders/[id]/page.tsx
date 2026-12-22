import { setRequestLocale } from "next-intl/server";

import { OrderView } from "~/views/account/order-view";

export default async function AccountOrderPage({
  params,
}: PageProps<"/[locale]/account/orders/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <OrderView id={id} />;
}

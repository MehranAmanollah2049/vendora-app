import { setRequestLocale } from "next-intl/server";

import { AdminOrderView } from "~/views/admin/order-view";

export default async function AdminOrderPage({
  params,
}: PageProps<"/[locale]/admin/orders/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <AdminOrderView id={id} />;
}

import { setRequestLocale } from "next-intl/server";

import { VendoraSellProductView } from "~/views/admin/vendora-offers-view";

export default async function AdminSellProductPage({
  params,
}: PageProps<"/[locale]/admin/offers/sell/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <VendoraSellProductView id={id} />;
}

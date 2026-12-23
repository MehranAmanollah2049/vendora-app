import { setRequestLocale } from "next-intl/server";

import { SellerShipmentView } from "~/views/seller/shipment-view";

export default async function SellerShipmentPage({
  params,
}: PageProps<"/[locale]/seller/shipments/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <SellerShipmentView id={id} />;
}

import { setRequestLocale } from "next-intl/server";

import { SellProductView } from "~/views/seller/sell-product-view";

export default async function SellProductPage({
  params,
}: PageProps<"/[locale]/seller/sell/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <SellProductView id={id} />;
}

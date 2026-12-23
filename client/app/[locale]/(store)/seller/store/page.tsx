import { setRequestLocale } from "next-intl/server";

import { SellerStoreView } from "~/views/seller/store-view";

export default async function SellerStorePage({
  params,
}: PageProps<"/[locale]/seller/store">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SellerStoreView />;
}

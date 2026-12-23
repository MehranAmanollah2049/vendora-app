import { setRequestLocale } from "next-intl/server";

import { NewProductView } from "~/views/seller/new-product-view";

export default async function NewProductPage({
  params,
}: PageProps<"/[locale]/seller/sell/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NewProductView />;
}

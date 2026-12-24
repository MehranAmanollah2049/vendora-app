import { setRequestLocale } from "next-intl/server";

import { NewProductView } from "~/views/seller/new-product-view";

/** "Add a product": the seller wizard, live at once (PRD §4.1). */
export default async function AdminNewProductPage({
  params,
}: PageProps<"/[locale]/admin/products/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <NewProductView admin />;
}

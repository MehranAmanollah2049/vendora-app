import { setRequestLocale } from "next-intl/server";

import { AdminProductView } from "~/views/admin/product-view";

export default async function AdminProductPage({
  params,
}: PageProps<"/[locale]/admin/products/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <AdminProductView id={id} />;
}

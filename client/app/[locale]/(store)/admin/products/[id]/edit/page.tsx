import { setRequestLocale } from "next-intl/server";

import { AdminProductEditView } from "~/views/admin/product-edit-view";

export default async function AdminProductEditPage({
  params,
}: PageProps<"/[locale]/admin/products/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <AdminProductEditView id={id} />;
}

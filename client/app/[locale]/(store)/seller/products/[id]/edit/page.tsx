import { setRequestLocale } from "next-intl/server";

import { NewProductView } from "~/views/seller/new-product-view";

/** "Edit and send again": the new product wizard on a submission. */
export default async function EditSubmissionPage({
  params,
}: PageProps<"/[locale]/seller/products/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <NewProductView editId={id} />;
}

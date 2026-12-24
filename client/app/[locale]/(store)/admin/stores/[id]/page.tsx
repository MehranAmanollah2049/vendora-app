import { setRequestLocale } from "next-intl/server";

import { AdminStoreView } from "~/views/admin/stores-view";

export default async function AdminStorePage({
  params,
}: PageProps<"/[locale]/admin/stores/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <AdminStoreView id={id} />;
}

import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminCategoriesView } from "~/views/admin/categories-view";

export default async function AdminCategoriesPage({
  params,
}: PageProps<"/[locale]/admin/categories">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The picked category lives in the URL.
    <Suspense>
      <AdminCategoriesView />
    </Suspense>
  );
}

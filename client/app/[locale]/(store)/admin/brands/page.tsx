import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminBrandsView } from "~/views/admin/brands-view";

export default async function AdminBrandsPage({
  params,
}: PageProps<"/[locale]/admin/brands">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The search and page live in the URL.
    <Suspense>
      <AdminBrandsView />
    </Suspense>
  );
}

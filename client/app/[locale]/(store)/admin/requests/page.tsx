import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminRequestsView } from "~/views/admin/requests-view";

export default async function AdminRequestsPage({
  params,
}: PageProps<"/[locale]/admin/requests">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The type and page live in the URL.
    <Suspense>
      <AdminRequestsView />
    </Suspense>
  );
}

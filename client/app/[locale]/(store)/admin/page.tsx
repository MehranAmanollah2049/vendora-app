import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminView } from "~/views/admin/admin-view";

export default async function AdminPage({
  params,
}: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The 7 / 30 days switch lives in the URL.
    <Suspense>
      <AdminView />
    </Suspense>
  );
}

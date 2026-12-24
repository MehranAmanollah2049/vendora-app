import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminSettingsView } from "~/views/admin/settings-view";

export default async function AdminSettingsPage({
  params,
}: PageProps<"/[locale]/admin/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its filters and pages live in the URL.
    <Suspense>
      <AdminSettingsView />
    </Suspense>
  );
}

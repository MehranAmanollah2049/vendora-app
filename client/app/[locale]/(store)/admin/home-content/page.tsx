import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminHomeContentView } from "~/views/admin/home-content-view";

export default async function AdminHomeContentPage({
  params,
}: PageProps<"/[locale]/admin/home-content">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its filters and pages live in the URL.
    <Suspense>
      <AdminHomeContentView />
    </Suspense>
  );
}

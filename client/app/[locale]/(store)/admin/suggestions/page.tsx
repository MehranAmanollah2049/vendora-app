import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminSuggestionsView } from "~/views/admin/suggestions-view";

export default async function AdminSuggestionsPage({
  params,
}: PageProps<"/[locale]/admin/suggestions">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The tab and page live in the URL.
    <Suspense>
      <AdminSuggestionsView />
    </Suspense>
  );
}

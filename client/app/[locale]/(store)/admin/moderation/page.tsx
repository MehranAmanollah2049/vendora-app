import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminModerationView } from "~/views/admin/moderation-view";

export default async function AdminModerationPage({
  params,
}: PageProps<"/[locale]/admin/moderation">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The type, filter, search and page live in the URL.
    <Suspense>
      <AdminModerationView />
    </Suspense>
  );
}

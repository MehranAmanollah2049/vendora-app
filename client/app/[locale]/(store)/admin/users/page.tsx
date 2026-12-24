import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminUsersView } from "~/views/admin/users-view";

export default async function AdminUsersPage({
  params,
}: PageProps<"/[locale]/admin/users">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // The search, role and page live in the URL.
    <Suspense>
      <AdminUsersView />
    </Suspense>
  );
}

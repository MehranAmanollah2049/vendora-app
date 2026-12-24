import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { AdminUserView } from "~/views/admin/user-view";

export default async function AdminUserPage({
  params,
}: PageProps<"/[locale]/admin/users/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return (
    // The orders' page lives in the URL.
    <Suspense>
      <AdminUserView id={id} />
    </Suspense>
  );
}

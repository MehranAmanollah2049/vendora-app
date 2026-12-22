import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { NotificationsView } from "~/views/account/notifications-view";

export default async function AccountNotificationsPage({
  params,
}: PageProps<"/[locale]/account/notifications">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its tab, category and page live in the URL, read in the browser.
    <Suspense>
      <NotificationsView />
    </Suspense>
  );
}

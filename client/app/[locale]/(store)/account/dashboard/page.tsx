import { setRequestLocale } from "next-intl/server";

import { DashboardView } from "~/views/account/dashboard-view";

export default async function AccountDashboardPage({
  params,
}: PageProps<"/[locale]/account/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <DashboardView />;
}

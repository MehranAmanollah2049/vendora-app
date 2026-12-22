import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountDashboardPage({
  params,
}: PageProps<"/[locale]/account/dashboard">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="dashboard" />;
}

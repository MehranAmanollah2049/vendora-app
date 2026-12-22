import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountVisitsPage({
  params,
}: PageProps<"/[locale]/account/visits">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="visits" />;
}

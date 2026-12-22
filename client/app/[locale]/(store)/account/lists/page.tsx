import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountListsPage({
  params,
}: PageProps<"/[locale]/account/lists">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="lists" />;
}

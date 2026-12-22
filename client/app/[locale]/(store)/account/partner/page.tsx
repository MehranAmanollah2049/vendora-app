import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountPartnerPage({
  params,
}: PageProps<"/[locale]/account/partner">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="partner" />;
}

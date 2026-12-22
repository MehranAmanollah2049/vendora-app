import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountWalletPage({
  params,
}: PageProps<"/[locale]/account/wallet">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="wallet" />;
}

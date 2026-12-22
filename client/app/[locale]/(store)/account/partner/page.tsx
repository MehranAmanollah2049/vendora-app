import { setRequestLocale } from "next-intl/server";

import { PartnerView } from "~/views/account/partner-view";

export default async function AccountPartnerPage({
  params,
}: PageProps<"/[locale]/account/partner">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PartnerView />;
}

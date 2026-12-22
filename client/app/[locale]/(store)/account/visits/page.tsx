import { setRequestLocale } from "next-intl/server";

import { VisitsView } from "~/views/account/visits-view";

export default async function AccountVisitsPage({
  params,
}: PageProps<"/[locale]/account/visits">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <VisitsView />;
}

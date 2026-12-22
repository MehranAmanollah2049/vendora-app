import { setRequestLocale } from "next-intl/server";

import { AddressesView } from "~/views/account/addresses-view";

export default async function AccountAddressesPage({
  params,
}: PageProps<"/[locale]/account/addresses">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <AddressesView />;
}

import { setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

import { WalletView } from "~/views/account/wallet-view";

export default async function AccountWalletPage({
  params,
}: PageProps<"/[locale]/account/wallet">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    // Its filters, page and the top-up coming back live in the URL.
    <Suspense>
      <WalletView />
    </Suspense>
  );
}

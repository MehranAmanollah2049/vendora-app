import { setRequestLocale } from "next-intl/server";

import { ListsView } from "~/views/account/lists-view";

export default async function AccountListsPage({
  params,
}: PageProps<"/[locale]/account/lists">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ListsView />;
}

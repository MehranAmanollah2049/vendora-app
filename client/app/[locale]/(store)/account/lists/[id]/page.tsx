import { setRequestLocale } from "next-intl/server";

import { ListView } from "~/views/account/list-view";

export default async function AccountListPage({
  params,
}: PageProps<"/[locale]/account/lists/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <ListView id={id} />;
}

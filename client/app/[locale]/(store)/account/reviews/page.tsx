import { setRequestLocale } from "next-intl/server";

import { PanelView } from "~/views/account/panel-view";

export default async function AccountReviewsPage({
  params,
}: PageProps<"/[locale]/account/reviews">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PanelView page="reviews" />;
}

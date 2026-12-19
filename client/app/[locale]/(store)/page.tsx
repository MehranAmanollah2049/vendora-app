import { setRequestLocale } from "next-intl/server";

import { HomeView } from "~/views/home/home-view";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <HomeView />;
}

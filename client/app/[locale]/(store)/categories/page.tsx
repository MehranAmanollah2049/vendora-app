import { setRequestLocale } from "next-intl/server";

import { CategoriesView } from "~/views/categories/categories-view";

export default async function CategoriesPage({
  params,
}: PageProps<"/[locale]/categories">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CategoriesView />;
}

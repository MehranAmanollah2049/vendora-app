import { HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { createLoader } from "nuqs/server";

import type { Locale } from "~/i18n/routing";
import { isSlug, listOf, listParsers } from "~/modules/products/params";
import { prefetchProducts } from "~/modules/products/prefetch";
import { ProductsView } from "~/views/products/products-view";

const loadParams = createLoader(listParsers);

export default async function CategoryPage({
  params,
  searchParams,
}: PageProps<"/[locale]/categories/[slug]">) {
  const { slug, locale: lang } = await params;
  const locale = lang as Locale;
  setRequestLocale(locale);
  if (!isSlug(slug)) notFound();
  const list = listOf(await loadParams(searchParams), { category: slug });
  const { first, state } = await prefetchProducts(list, locale);
  // A category the server knows is on its own level, also an empty one.
  const level = first?.meta.facets?.category;
  if (level && ![...level.path, ...level.options].some((c) => c.slug === slug))
    notFound();
  return (
    <HydrationBoundary state={state}>
      <ProductsView />
    </HydrationBoundary>
  );
}

import { HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";
import { createLoader } from "nuqs/server";

import type { Locale } from "~/i18n/routing";
import { listOf, listParsers } from "~/modules/products/params";
import { prefetchProducts } from "~/modules/products/prefetch";
import { ProductsView } from "~/views/products/products-view";

const loadParams = createLoader(listParsers);

export default async function ProductsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/products">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const list = listOf(await loadParams(searchParams));
  const { state } = await prefetchProducts(list, locale);
  return (
    <HydrationBoundary state={state}>
      <ProductsView />
    </HydrationBoundary>
  );
}

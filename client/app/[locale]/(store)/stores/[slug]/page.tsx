import { HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { createLoader } from "nuqs/server";

import type { Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import { isSlug, listOf, listParsers } from "~/modules/products/params";
import { prefetchProducts } from "~/modules/products/prefetch";
import { prefetchStories } from "~/modules/stories/prefetch";
import type { StoreDetail } from "~/modules/stores/types";
import { ProductsView } from "~/views/products/products-view";

const loadParams = createLoader(listParsers);

export default async function StorePage({
  params,
  searchParams,
}: PageProps<"/[locale]/stores/[slug]">) {
  const { slug, locale: lang } = await params;
  const locale = lang as Locale;
  setRequestLocale(locale);
  if (!isSlug(slug)) notFound();
  const list = {
    ...listOf(await loadParams(searchParams), { seller: [] }),
    store: slug,
  };
  const [store, { state }, stories] = await Promise.all([
    fetchPublic<StoreDetail>(`/stores/${slug}`, locale),
    prefetchProducts(list, locale),
    prefetchStories(locale, slug),
  ]);
  // The error page offers to try again.
  if (!store) throw new Error("The store couldn't be loaded");
  return (
    <HydrationBoundary state={state}>
      <HydrationBoundary state={stories}>
        <ProductsView store={store} />
      </HydrationBoundary>
    </HydrationBoundary>
  );
}

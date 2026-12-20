import { HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { createLoader } from "nuqs/server";

import type { Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import type { BrandDetail } from "~/modules/brands/types";
import { isSlug, listOf, listParsers } from "~/modules/products/params";
import { prefetchProducts } from "~/modules/products/prefetch";
import { ProductsView } from "~/views/products/products-view";

const loadParams = createLoader(listParsers);

export default async function BrandPage({
  params,
  searchParams,
}: PageProps<"/[locale]/brands/[slug]">) {
  const { slug, locale: lang } = await params;
  const locale = lang as Locale;
  setRequestLocale(locale);
  if (!isSlug(slug)) notFound();
  const list = listOf(await loadParams(searchParams), { brand: [slug] });
  const [brand, { state }] = await Promise.all([
    fetchPublic<BrandDetail>(`/brands/${slug}`, locale),
    prefetchProducts(list, locale),
  ]);
  // The error page offers to try again.
  if (!brand) throw new Error("The brand couldn't be loaded");
  return (
    <HydrationBoundary state={state}>
      <ProductsView brand={brand} />
    </HydrationBoundary>
  );
}

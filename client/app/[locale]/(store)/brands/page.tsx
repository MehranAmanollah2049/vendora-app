import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";

import type { Locale } from "~/i18n/routing";
import { fetchPublic } from "~/lib/api-server";
import { makeQueryClient } from "~/lib/query-client";
import { brandKeys } from "~/modules/brands/keys";
import type { BrandIndex } from "~/modules/brands/types";
import { BrandsView } from "~/views/brands/brands-view";

export default async function BrandsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/brands">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  // The search and the category are in the URL: rendered per request.
  await searchParams;
  const index = await fetchPublic<BrandIndex>("/brands", locale);
  const queryClient = makeQueryClient();
  if (index) queryClient.setQueryData(brandKeys.index(locale), index);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BrandsView />
    </HydrationBoundary>
  );
}

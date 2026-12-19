import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { setRequestLocale } from "next-intl/server";
import { createLoader } from "nuqs/server";

import type { Locale } from "~/i18n/routing";
import { fetchPublicEnvelope } from "~/lib/api-server";
import { makeQueryClient } from "~/lib/query-client";
import type { Paginated } from "~/lib/api-client";
import { productKeys, productsPath } from "~/modules/products/keys";
import { listOf, listParsers } from "~/modules/products/params";
import type {
  ProductCardData,
  ProductListMeta,
} from "~/modules/products/types";
import { ProductsView } from "~/views/products/products-view";

const loadParams = createLoader(listParsers);

export default async function ProductsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/products">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const list = listOf(await loadParams(searchParams));
  const first = await fetchPublicEnvelope<
    Paginated<ProductCardData, ProductListMeta>
  >(productsPath(list, null), locale);
  const queryClient = makeQueryClient();
  if (first) {
    queryClient.setQueryData(productKeys.list(locale, list), {
      pages: [first],
      pageParams: [null],
    });
  }
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProductsView />
    </HydrationBoundary>
  );
}

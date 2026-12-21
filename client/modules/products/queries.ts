import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";

import { api } from "~/lib/api-client";

import { productKeys, productsPath } from "./keys";
import type { ProductList } from "./params";
import type {
  Comparison,
  PricePoint,
  ProductCardData,
  ProductDetail,
  ProductListMeta,
  ProductVariant,
} from "./types";

const listQuery = (locale: string, list: ProductList) =>
  infiniteQueryOptions({
    queryKey: productKeys.list(locale, list),
    queryFn: ({ pageParam, signal }) =>
      api.list<ProductCardData, ProductListMeta>(
        productsPath(list, pageParam),
        { signal },
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.meta.nextCursor,
    staleTime: 60_000,
  });

/** A list that grows as it is scrolled. While another sort or search loads,
 * the old results stay (`isPlaceholderData`). */
export function useProducts(list: ProductList) {
  return useInfiniteQuery({
    ...listQuery(useLocale(), list),
    placeholderData: keepPreviousData,
    // It would ask for every page again and move what is being read.
    refetchOnWindowFocus: false,
  });
}

/** Loads a list that is about to be asked for. */
export function usePrefetchProducts() {
  const client = useQueryClient();
  const locale = useLocale();
  return (list: ProductList) =>
    void client.prefetchInfiniteQuery(listQuery(locale, list));
}

/** Says that `list` is what `from` already answered, so it isn't asked again. */
export function useSameProducts() {
  const client = useQueryClient();
  const locale = useLocale();
  return (list: ProductList, from: ReturnType<typeof useProducts>["data"]) =>
    client.setQueryData(listQuery(locale, list).queryKey, from);
}

/** The product page's product, from what its server page loaded. */
export function useProduct(product: ProductDetail) {
  return useQuery({
    queryKey: productKeys.detail(useLocale(), product.id),
    queryFn: ({ signal }) =>
      api.get<ProductDetail>(`/products/${product.id}`, { signal }),
    initialData: product,
    staleTime: 60_000,
  });
}

/** The compared products, from what the server page loaded. After one is taken
 * out, the old answer stays while the new one loads. */
export function useComparison(ids: string[], loaded: Comparison | undefined) {
  const isLoaded =
    loaded?.products.map((p) => p.id).join() === ids.join() && ids.length > 1;
  return useQuery({
    queryKey: productKeys.compare(useLocale(), ids),
    queryFn: ({ signal }) =>
      api.get<Comparison>(`/products/compare?ids=${ids.join()}`, { signal }),
    enabled: ids.length > 1,
    initialData: isLoaded ? loaded : undefined,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export const PRICE_RANGES = [30, 90, 180] as const;
export type PriceRange = (typeof PRICE_RANGES)[number];

/** What a variant cost over the last `days`. The other ranges load with it, so
 * they open at once; while another variant loads, the old one's stay. */
export function usePriceHistory(
  productId: string,
  variant: ProductVariant,
  days: PriceRange,
) {
  const client = useQueryClient();
  const { id } = variant;
  const price = variant.offers[0]?.price;
  const query = (range: PriceRange) =>
    queryOptions({
      queryKey: productKeys.prices(id, range, price),
      queryFn: async ({ signal }) => {
        const path = `/products/${productId}/price-history?variantId=${id}&days=${range}`;
        return (await api.get<{ points: PricePoint[] }>(path, { signal }))
          .points;
      },
      staleTime: 60_000,
    });
  const result = useQuery({
    ...query(days),
    placeholderData: keepPreviousData,
  });
  const { isSuccess } = result;
  useEffect(() => {
    if (!isSuccess) return;
    for (const range of PRICE_RANGES) void client.prefetchQuery(query(range));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` follows these
  }, [client, isSuccess, productId, id, price]);
  return result;
}

/** Counts the visit in the product's views, for guests too. In the
 * background: when it fails, nothing is said. */
export function useCountView(productId: string) {
  useEffect(() => {
    api.post(`/products/${productId}/views`).catch(() => undefined);
  }, [productId]);
}

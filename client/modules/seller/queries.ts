import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { useHydrated } from "~/hooks/use-hydrated";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";

import type {
  CatalogHit,
  CategoryForm,
  DashboardDays,
  NewOffer,
  NewProduct,
  NewVariant,
  ProductHead,
  SellerDashboard,
  SellerSummary,
  SellProduct,
  SubmittedProduct,
} from "./types";

export const sellerKeys = {
  all: ["seller"] as const,
  summary: ["seller", "summary"] as const,
  dashboard: (days: DashboardDays) => ["seller", "dashboard", days] as const,
  catalog: (q: string, locale: string) =>
    ["seller", "catalog", locale, q] as const,
  product: (id: string, locale: string) =>
    ["seller", "product", locale, id] as const,
  categoryForm: (slug: string, locale: string) =>
    ["seller", "category-form", locale, slug] as const,
};

/** "Sell this" search hits; the last ones stay while the next load. */
export function useCatalogSearch(q: string) {
  const query = useQuery({
    queryKey: sellerKeys.catalog(q, useLocale()),
    queryFn: ({ signal }) =>
      api.get<CatalogHit[]>(`/seller/catalog?${new URLSearchParams({ q })}`, {
        signal,
      }),
    enabled: useHasStore() && q.length >= 2,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
  return useHydrationSafe(query);
}

/** The product a seller picked: its axes, variants and the store's offers. */
export function useSellProduct(id: string) {
  const query = useQuery({
    queryKey: sellerKeys.product(id, useLocale()),
    queryFn: ({ signal }) =>
      api.get<SellProduct>(`/seller/catalog/${id}`, { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** Adds a variant (or a new color) to sell; answers its id. */
export function useAddVariant(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewVariant) =>
      api.post<{ id: string }>(`/seller/products/${productId}/variants`, body),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["seller", "product"] }),
  });
}

/** Publishes offers, all or none. */
export function useCreateOffers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (offers: NewOffer[]) =>
      api.post<{ ids: string[] }>("/seller/offers", { offers }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** Only people with a store may ask (PRD §2). */
const useHasStore = () => !!useMe().data?.storeId;

/** A seller page's parts hydrate late (the page sits in a Suspense boundary,
 * the frame queries first), so the data may be here before they match their
 * HTML: hide it until they have, as `useCart` does. Client navigations show
 * cached data at once. */
function useHydrationSafe<T extends { data: unknown }>(query: T): T {
  const hydrated = useHydrated();
  return hydrated ? query : { ...query, data: undefined };
}

/** The panel frame on every seller page: the store, the balance, the badges. */
export function useSellerSummary() {
  const query = useQuery({
    queryKey: sellerKeys.summary,
    queryFn: ({ signal }) =>
      api.get<SellerSummary>("/seller/summary", { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** The dashboard of the last `days`; the other period stays on screen while
 * it loads. */
export function useSellerDashboard(days: DashboardDays) {
  const query = useQuery({
    queryKey: sellerKeys.dashboard(days),
    queryFn: ({ signal }) =>
      api.get<SellerDashboard>(`/seller/dashboard?days=${days}`, { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
  return useHydrationSafe(query);
}

/** What the new product wizard asks for a leaf category. */
export function useCategoryForm(slug: string | null) {
  const query = useQuery({
    queryKey: sellerKeys.categoryForm(slug ?? "", useLocale()),
    queryFn: ({ signal }) =>
      api.get<CategoryForm>(`/seller/categories/${slug}`, { signal }),
    enabled: useHasStore() && !!slug,
    meta: PERSONAL,
    staleTime: 5 * 60_000,
  });
  return useHydrationSafe(query);
}

/** A product photo with a transparent background (PRD §14.8); its URL. */
export const uploadProductPhoto = async (file: File) =>
  (await api.upload<{ url: string }>("/uploads/images?kind=product", file)).url;

/** The duplicate check before sending (`dryRun`): writes nothing. */
export function useCheckProduct() {
  return useMutation({
    mutationFn: async (body: NewProduct) =>
      (
        await api.post<{ meta: { possibleDuplicates: ProductHead[] } }>(
          "/seller/products?dryRun=1",
          body,
          { envelope: true },
        )
      ).meta.possibleDuplicates,
  });
}

/** Sends a new product for review. */
export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewProduct) =>
      api.post<SubmittedProduct>("/seller/products", body),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** "Translate all" (PRD §4.20): English fields into fa, ar and ckb. */
export const translateAll = (fields: Record<string, string>) =>
  api.post<Record<"fa" | "ar" | "ckb", Record<string, string>>>("/translate", {
    fields,
  });

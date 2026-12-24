import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { useHydrated } from "~/hooks/use-hydrated";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";
import type { DashboardDays } from "~/modules/seller/types";

import { sellerKeys } from "~/modules/seller/queries";

import type {
  AdminDashboard,
  AdminProduct,
  AdminProductRow,
  AdminProductsMeta,
  ProductEdit,
  ProductTab,
  AdminOrder,
  AdminOrderRow,
  AdminOrdersMeta,
  AdminShipmentRow,
  AdminSummary,
  AdminSuggestion,
  AdminSuggestionsMeta,
  AdminBrand,
  AdminRequest,
  AdminRequestsMeta,
  BrandInput,
  PageMeta,
  RequestType,
  ModerationItem,
  AdminCategory,
  CategoryInput,
  ModerationMeta,
  ModerationTab,
  ModerationType,
  OrderView,
  SuggestionTab,
} from "./types";

export const adminKeys = {
  all: ["admin"] as const,
  summary: ["admin", "summary"] as const,
  dashboard: (days: DashboardDays) => ["admin", "dashboard", days] as const,
  orders: ["admin", "orders"] as const,
  orderList: (
    view: OrderView,
    q: string,
    store: string,
    status: string,
    page: number | "all",
  ) => ["admin", "orders", "list", view, q, store, status, page] as const,
  order: (id: string, locale: string) =>
    ["admin", "orders", "one", locale, id] as const,
  products: ["admin", "products"] as const,
  productList: (
    tab: ProductTab,
    q: string,
    store: string,
    page: number | "all",
    locale: string,
  ) => ["admin", "products", "list", tab, q, store, page, locale] as const,
  product: (id: string, locale: string) =>
    ["admin", "products", "one", id, locale] as const,
  suggestions: ["admin", "suggestions"] as const,
  moderation: ["admin", "moderation"] as const,
  categories: ["admin", "categories"] as const,
  moderationList: (
    type: ModerationType,
    tab: ModerationTab,
    q: string,
    page: number | "all",
    locale: string,
  ) => ["admin", "moderation", type, tab, q, page, locale] as const,
  brands: ["admin", "brands"] as const,
  brandList: (q: string, page: number | "all", locale: string) =>
    ["admin", "brands", q, page, locale] as const,
  requests: ["admin", "requests"] as const,
  requestList: (
    type: RequestType,
    status: "pending" | "decided",
    page: number | "all",
  ) => ["admin", "requests", type, status, page] as const,
  suggestionList: (tab: SuggestionTab, page: number | "all", locale: string) =>
    ["admin", "suggestions", tab, page, locale] as const,
};

/** Only admins may ask (PRD §2). */
export const useIsAdmin = () => useMe().data?.role === "admin";

/** Hidden until the page has hydrated, as the seller panel's
 * `useHydrationSafe`. */
function useHydrationSafe<T extends { data: unknown }>(query: T): T {
  const hydrated = useHydrated();
  return hydrated ? query : { ...query, data: undefined };
}

/** The panel frame on every admin page: Auto-process and the queues. */
export function useAdminSummary() {
  const query = useQuery({
    queryKey: adminKeys.summary,
    queryFn: ({ signal }) =>
      api.get<AdminSummary>("/admin/summary", { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** The other period stays on screen while it loads. */
export function useAdminDashboard(days: DashboardDays) {
  const query = useQuery({
    queryKey: adminKeys.dashboard(days),
    queryFn: ({ signal }) =>
      api.get<AdminDashboard>(`/admin/dashboard?days=${days}`, { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
  return useHydrationSafe(query);
}

/** Orders or shipments: one page on desktop (`page`), every page so far on
 * phones (`null`, the next on scroll), as the seller's shipments. */
export function useAdminOrders<V extends OrderView>(
  view: V,
  q: string,
  store: string,
  status: string,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: adminKeys.orderList(view, q, store, status, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<
        V extends "orders" ? AdminOrderRow : AdminShipmentRow,
        AdminOrdersMeta
      >(
        `/admin/${view}?${new URLSearchParams({
          ...(q && { q }),
          ...(view === "shipments" && store && { store }),
          ...(status && { status }),
          page: String(pageParam),
        })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useIsAdmin() && on,
    meta: PERSONAL,
    // Orders and shipments rows differ: keep the old page only in one tab.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === view ? previous : undefined,
  });
}

export function useAdminOrder(id: string) {
  const query = useQuery({
    queryKey: adminKeys.order(id, useLocale()),
    queryFn: ({ signal }) =>
      api.get<AdminOrder>(`/admin/orders/${id}`, { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** One tab of Products: a page on desktop, every page so far on phones
 * (`null`), as the orders. */
export function useAdminProducts(
  tab: ProductTab,
  q: string,
  store: string,
  page: number | null,
  on: boolean,
) {
  const locale = useLocale();
  return useInfiniteQuery({
    queryKey: adminKeys.productList(tab, q, store, page ?? "all", locale),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminProductRow, AdminProductsMeta>(
        `/admin/products?${new URLSearchParams({
          status: tab,
          ...(q && { q }),
          ...(store && { store }),
          page: String(pageParam),
        })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useIsAdmin() && on,
    meta: PERSONAL,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === tab ? previous : undefined,
  });
}

export function useAdminProduct(id: string | null) {
  const query = useQuery({
    queryKey: adminKeys.product(id ?? "", useLocale()),
    queryFn: ({ signal }) =>
      api.get<AdminProduct>(`/admin/products/${id}`, { signal }),
    enabled: useIsAdmin() && !!id,
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

export type ProductAction =
  | { kind: "approve" | "hide" | "unhide" | "reopen" }
  | { kind: "reject"; reason: string }
  | { kind: "merge"; intoId: string }
  | { kind: "color"; value: string; approve: boolean | "reopen" }
  | { kind: "edit"; body: ProductEdit };

/** Every decision on a product; the lists, the frame's counts and the
 * storefront's copy refetch. */
export function useProductAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: ProductAction) => {
      const path = `/admin/products/${id}`;
      switch (action.kind) {
        case "edit":
          return api.patch<void>(path, action.body);
        case "color":
          return api.post<void>(
            `${path}/colors/${action.value}/${
              action.approve === "reopen"
                ? "reopen"
                : action.approve
                  ? "approve"
                  : "reject"
            }`,
          );
        case "reject":
          return api.post<void>(`${path}/reject`, { reason: action.reason });
        case "merge":
          return api.post<void>(`${path}/merge`, { intoId: action.intoId });
        default:
          return api.post<void>(`${path}/${action.kind}`);
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.products }),
        queryClient.invalidateQueries({ queryKey: adminKeys.summary }),
        queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]),
  });
}

/** One tab of Edit suggestions: a page on desktop, every page so far on
 * phones (`null`), as the products. */
export function useAdminSuggestions(
  tab: SuggestionTab,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: adminKeys.suggestionList(tab, page ?? "all", useLocale()),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminSuggestion, AdminSuggestionsMeta>(
        `/admin/suggestions?status=${tab}&page=${pageParam}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useIsAdmin() && on,
    meta: PERSONAL,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === tab ? previous : undefined,
  });
}

export type SuggestionAction =
  { kind: "approve" | "reopen" } | { kind: "reject"; reason: string };

/** A decision on one suggestion; the queue, the frame's counts and the
 * product refetch. */
export function useSuggestionAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: SuggestionAction) =>
      api.post<void>(
        `/admin/suggestions/${id}/${action.kind}`,
        action.kind === "reject" ? { reason: action.reason } : undefined,
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.suggestions }),
        queryClient.invalidateQueries({ queryKey: adminKeys.summary }),
        queryClient.invalidateQueries({ queryKey: adminKeys.products }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]),
  });
}

/** One kind and status of Reviews & Q&A: a page on desktop, every page so
 * far on phones (`null`), as the products. */
export function useModeration(
  type: ModerationType,
  tab: ModerationTab,
  q: string,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: adminKeys.moderationList(
      type,
      tab,
      q,
      page ?? "all",
      useLocale(),
    ),
    queryFn: ({ pageParam, signal }) =>
      api.list<ModerationItem, ModerationMeta>(
        `/admin/moderation/${type}?${new URLSearchParams({
          status: tab,
          page: String(pageParam),
          ...(q && { q }),
        })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useIsAdmin() && on,
    meta: PERSONAL,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === type ? previous : undefined,
  });
}

export type ModerationAction =
  | { kind: "approve" | "show" | "reopen" }
  | { kind: "reject" | "hide"; reason: string };

/** A decision on one post; the queue, the frame's counts and the product
 * pages refetch. */
export function useModerationAction(type: ModerationType, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: ModerationAction) =>
      api.post<void>(
        `/admin/moderation/${type}/${id}/${action.kind}`,
        "reason" in action ? { reason: action.reason } : undefined,
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.moderation }),
        queryClient.invalidateQueries({ queryKey: adminKeys.summary }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]),
  });
}

/** Every category, siblings in order (PRD §3.3); the page builds the tree. */
export function useAdminCategories() {
  return useQuery({
    queryKey: adminKeys.categories,
    queryFn: ({ signal }) =>
      api.get<AdminCategory[]>("/admin/categories", { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
}

export type CategoryAction =
  | { kind: "create"; input: CategoryInput }
  | { kind: "update"; id: string; input: CategoryInput }
  | { kind: "delete"; id: string }
  | { kind: "reorder"; ids: string[] };

/** A change to the tree; the tree, the storefront menu and filters refetch. */
export function useCategoryAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: CategoryAction): Promise<unknown> => {
      const path = "/admin/categories";
      switch (action.kind) {
        case "create":
          return api.post<{ id: string }>(path, action.input);
        case "update":
          return api.patch<void>(`${path}/${action.id}`, action.input);
        case "delete":
          return api.delete<void>(`${path}/${action.id}`);
        case "reorder":
          return api.post<void>(`${path}/reorder`, { ids: action.ids });
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.categories }),
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
      ]),
  });
}

/** Catalog → Brands: a page on desktop, every page so far on phones
 * (`null`), as the products. */
export function useAdminBrands(q: string, page: number | null, on: boolean) {
  return useInfiniteQuery({
    queryKey: adminKeys.brandList(q, page ?? "all", useLocale()),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminBrand, PageMeta>(
        `/admin/brands?${new URLSearchParams({
          page: String(pageParam),
          ...(q && { q }),
        })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useIsAdmin() && on,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

export type BrandAction =
  | { kind: "create"; input: BrandInput; logoFile?: File }
  | { kind: "update"; id: string; input: BrandInput; logoFile?: File }
  | { kind: "delete"; id: string };

/** A change to a brand (a new logo file is uploaded first); the list, the
 * home page and the brand pages refetch. */
export function useBrandAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (action: BrandAction): Promise<unknown> => {
      const path = "/admin/brands";
      if (action.kind === "delete") {
        return api.delete<void>(`${path}/${action.id}`);
      }
      const input = action.logoFile
        ? {
            ...action.input,
            logo: (
              await api.upload<{ url: string }>(
                "/uploads/images?kind=logo",
                action.logoFile,
              )
            ).url,
          }
        : action.input;
      return action.kind === "create"
        ? api.post<{ id: string }>(path, input)
        : api.patch<void>(`${path}/${action.id}`, input);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.brands }),
        queryClient.invalidateQueries({ queryKey: ["brands"] }),
        queryClient.invalidateQueries({ queryKey: ["home"] }),
      ]),
  });
}

/** One type of request, waiting or decided: a page on desktop, every page
 * so far on phones (`null`). */
export function useAdminRequests(
  type: RequestType,
  status: "pending" | "decided",
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: adminKeys.requestList(type, status, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminRequest, AdminRequestsMeta>(
        `/admin/requests?type=${type}&status=${status}&page=${pageParam}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useIsAdmin() && on,
    meta: PERSONAL,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === type ? previous : undefined,
  });
}

export type RequestAction =
  { kind: "approve" | "reopen" } | { kind: "reject"; reason: string };

/** A decision on one request; the queue and the frame's counts refetch. */
export function useRequestAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: RequestAction) =>
      api.post<void>(
        `/admin/requests/${id}/${action.kind}`,
        action.kind === "reject" ? { reason: action.reason } : undefined,
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.requests }),
        queryClient.invalidateQueries({ queryKey: adminKeys.summary }),
      ]),
  });
}

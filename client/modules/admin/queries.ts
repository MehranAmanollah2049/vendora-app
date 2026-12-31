import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import type { Locale } from "~/i18n/routing";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";
import type { DashboardDays } from "~/modules/seller/types";

import { sellerKeys } from "~/modules/seller/queries";

import type {
  AdminAccount,
  AdminAuditEntry,
  AdminBanner,
  AdminLedgerEntry,
  AdminSettings,
  StoryGenerator,
  AdminWithdrawal,
  AuditActor,
  BannerInput,
  EmptyMeta,
  FinanceSummary,
  LedgerAccount,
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
  AdminStore,
  AdminStoreRow,
  AdminStoresMeta,
  AdminUser,
  AdminUserRow,
  StoreTab,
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
  users: ["admin", "users"] as const,
  userList: (q: string, role: string, page: number | "all") =>
    ["admin", "users", "list", q, role, page] as const,
  user: (id: string) => ["admin", "users", "one", id] as const,
  userOrders: (id: string, page: number | "all") =>
    ["admin", "users", "orders", id, page] as const,
  stores: ["admin", "stores"] as const,
  storeList: (tab: StoreTab, page: number | "all") =>
    ["admin", "stores", "list", tab, page] as const,
  store: (id: string) => ["admin", "stores", "one", id] as const,
  finance: ["admin", "finance"] as const,
  financeSummary: (days: DashboardDays) =>
    ["admin", "finance", "summary", days] as const,
  ledger: (account: LedgerAccount, page: number | "all") =>
    ["admin", "finance", "ledger", account, page] as const,
  withdrawals: (page: number | "all") =>
    ["admin", "finance", "withdrawals", page] as const,
  accounts: ["admin", "finance", "accounts"] as const,
  banners: ["admin", "banners"] as const,
  settings: ["admin", "settings"] as const,
  storyGenerator: ["admin", "story-generator"] as const,
  vendoraStore: ["admin", "vendora", "store"] as const,
  audit: (actor: AuditActor, q: string, page: number | "all") =>
    ["admin", "audit", actor, q, page] as const,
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
/** Opening the dashboard moves on what is overdue because its job was lost
 * (PRD §8.2); what moved comes back through `queue.updated`. */
export function useSweep() {
  const admin = useIsAdmin();
  useEffect(() => {
    if (admin) void api.post("/admin/jobs/sweep").catch(() => undefined);
  }, [admin]);
}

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

/** Users: a page on desktop, every page so far on phones (`null`). */
export function useAdminUsers(
  q: string,
  role: string,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: adminKeys.userList(q, role, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminUserRow, PageMeta>(
        `/admin/users?${new URLSearchParams({
          ...(q && { q }),
          ...(role && { role }),
          page: String(pageParam),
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

export function useAdminUser(id: string) {
  const query = useQuery({
    queryKey: adminKeys.user(id),
    queryFn: ({ signal }) =>
      api.get<AdminUser>(`/admin/users/${id}`, { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** One buyer's orders, as the Orders page lists them. */
export function useUserOrders(id: string, page: number | null, on: boolean) {
  return useInfiniteQuery({
    queryKey: adminKeys.userOrders(id, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminOrderRow, AdminOrdersMeta>(
        `/admin/orders?buyer=${id}&page=${pageParam}`,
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

/** The admin role or sign-in access of one user. */
export function useUserAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: {
      role?: "user" | "admin";
      status?: AdminUserRow["status"];
    }) => api.patch<void>(`/admin/users/${id}`, patch),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: adminKeys.users }),
  });
}

/** Stores: a page on desktop, every page so far on phones (`null`). */
export function useAdminStores(
  tab: StoreTab,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: adminKeys.storeList(tab, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<AdminStoreRow, AdminStoresMeta>(
        `/admin/stores?${new URLSearchParams({
          ...(tab !== "all" && { status: tab }),
          page: String(pageParam),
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

export function useAdminStore(id: string) {
  const query = useQuery({
    queryKey: adminKeys.store(id),
    queryFn: ({ signal }) =>
      api.get<AdminStore>(`/admin/stores/${id}`, { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** Suspend (with the reason) or activate; the storefront refetches too. */
export function useStoreAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      patch: { status: "suspended"; reason: string } | { status: "active" },
    ) => api.patch<void>(`/admin/stores/${id}`, patch),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.stores }),
        queryClient.invalidateQueries({ queryKey: adminKeys.users }),
      ]),
  });
}

/** A list: one page on desktop (`page`), every page so far on phones
 * (`null`, the next on scroll). */
function usePagedList<T, M extends PageMeta>(
  key: readonly unknown[],
  path: string,
  params: Record<string, string>,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam, signal }) =>
      api.list<T, M>(
        `${path}?${new URLSearchParams({ ...params, page: String(pageParam) })}`,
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

// Finance (10M).
export function useFinanceSummary(days: DashboardDays) {
  const query = useQuery({
    queryKey: adminKeys.financeSummary(days),
    queryFn: ({ signal }) =>
      api.get<FinanceSummary>(`/admin/finance/summary?days=${days}`, {
        signal,
      }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
  return useHydrationSafe(query);
}

export const useAdminLedger = (
  account: LedgerAccount,
  page: number | null,
  on: boolean,
) =>
  usePagedList<AdminLedgerEntry, EmptyMeta>(
    adminKeys.ledger(account, page ?? "all"),
    "/admin/finance/ledger",
    account === "all" ? {} : { account },
    page,
    on,
  );

export const useAdminWithdrawals = (page: number | null, on: boolean) =>
  usePagedList<AdminWithdrawal, PageMeta>(
    adminKeys.withdrawals(page ?? "all"),
    "/admin/withdrawals",
    {},
    page,
    on,
  );

/** Loaded with the Adjust button, so the dialog opens on the list. */
export function useAdjustableAccounts() {
  return useQuery({
    queryKey: adminKeys.accounts,
    queryFn: ({ signal }) =>
      api.get<AdminAccount[]>("/admin/finance/accounts", { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
}

/** Money moved: the finance page, the queues, the stores and users. */
function useMoneyMoved() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: adminKeys.all });
}

export type WithdrawalAction =
  | { kind: "approve" | "reopen"; id: string }
  | { kind: "reject"; id: string; reason: string };
export function useWithdrawalAction() {
  const moved = useMoneyMoved();
  return useMutation({
    mutationFn: (a: WithdrawalAction) =>
      api.post<void>(
        `/admin/withdrawals/${a.id}/${a.kind}`,
        a.kind === "reject" ? { reason: a.reason } : {},
      ),
    onSuccess: moved,
  });
}

export const adjust = (input: {
  owner: string;
  amount: number;
  note: string;
}) => api.post<void>("/admin/adjustments", input);
export function useAdjust() {
  const moved = useMoneyMoved();
  return useMutation({ mutationFn: adjust, onSuccess: moved });
}

// Home content (10N).
export function useAdminBanners() {
  const query = useQuery({
    queryKey: adminKeys.banners,
    queryFn: ({ signal }) =>
      api.get<AdminBanner[]>("/admin/banners", { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

export type BannerAction =
  | {
      kind: "create";
      input: BannerInput;
      files?: Partial<Record<Locale, File>>;
    }
  | {
      kind: "update";
      id: string;
      input: BannerInput;
      files?: Partial<Record<Locale, File>>;
    }
  | { kind: "delete"; id: string }
  | { kind: "reorder"; ids: string[] };

/** Uploads each new image first; the home page and search refetch. */
export function useBannerAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (a: BannerAction): Promise<unknown> => {
      const path = "/admin/banners";
      if (a.kind === "delete") return api.delete<void>(`${path}/${a.id}`);
      if (a.kind === "reorder")
        return api.post<void>(`${path}/reorder`, { ids: a.ids });
      const image = { ...a.input.image } as Record<string, string>;
      for (const [locale, file] of Object.entries(a.files ?? {})) {
        if (!file) continue;
        image[locale] = (
          await api.upload<{ url: string }>("/uploads/images?kind=banner", file)
        ).url;
      }
      const input = a.input.image || a.files ? { ...a.input, image } : a.input;
      return a.kind === "create"
        ? api.post<AdminBanner>(path, input)
        : api.patch<void>(`${path}/${a.id}`, input);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.banners }),
        queryClient.invalidateQueries({ queryKey: ["home"] }),
        queryClient.invalidateQueries({ queryKey: ["search"] }),
      ]),
  });
}

// Settings (10O).
export function useAdminSettings() {
  const query = useQuery({
    queryKey: adminKeys.settings,
    queryFn: ({ signal }) =>
      api.get<AdminSettings>("/admin/settings", { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

export function useVendoraStore() {
  const query = useQuery({
    queryKey: adminKeys.vendoraStore,
    queryFn: ({ signal }) =>
      api.get<{ returnDays: number }>("/admin/vendora/store", { signal }),
    enabled: useIsAdmin(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** Saves what changed: the settings, Vendora's returns, or both. */
export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      settings,
      returnDays,
    }: {
      settings?: Partial<AdminSettings>;
      returnDays?: number;
    }) => {
      await Promise.all([
        settings && api.patch<AdminSettings>("/admin/settings", settings),
        returnDays !== undefined &&
          api.patch<unknown>("/admin/vendora/store", { returnDays }),
      ]);
    },
    // The Auto-process strip, the home page's free shipping, Vendora's page.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["home"] }),
        queryClient.invalidateQueries({ queryKey: ["stores"] }),
      ]),
  });
}

/** Wipes everything and signs everyone out, so the page reloads after. */
export function useStoryGenerator() {
  const query = useQuery({
    queryKey: adminKeys.storyGenerator,
    queryFn: ({ signal }) =>
      api.get<StoryGenerator>("/admin/stories/generator", { signal }),
    enabled: useIsAdmin(),
    // Once the countdown is over, ask each minute until the batch is up.
    refetchInterval: (query) =>
      query.state.data && Date.parse(query.state.data.nextAt) <= Date.now()
        ? 60_000
        : false,
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** The story generator writes a batch now; how many stories. */
export const runStories = () =>
  api.post<{ made: number; status: StoryGenerator }>(
    "/admin/stories/generator/run",
  );

/** The countdown starts again now; nothing is posted or removed. */
export const resetStoryTimer = () =>
  api.post<StoryGenerator>("/admin/stories/generator/reset");

export const resetDemo = () =>
  api.post<void>("/admin/demo/reset", { confirm: "RESET" });

// Audit log (10P).
export const useAuditLog = (
  actor: AuditActor,
  q: string,
  page: number | null,
  on: boolean,
) =>
  usePagedList<AdminAuditEntry, EmptyMeta>(
    adminKeys.audit(actor, q, page ?? "all"),
    "/admin/audit-log",
    { ...(actor !== "all" && { actor }), ...(q && { q }) },
    page,
    on,
  );

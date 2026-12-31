import {
  infiniteQueryOptions,
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect } from "react";

import { useHydrated } from "~/hooks/use-hydrated";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { adminKeys, useIsAdmin } from "~/modules/admin/queries";
import { useMe } from "~/modules/auth/queries";

import type {
  BulkAction,
  BulkResult,
  CodeInput,
  CodesMeta,
  ScopeOption,
  SellerCode,
  CatalogHit,
  CategoryForm,
  LedgerBucket,
  LedgerMeta,
  PageMeta,
  SellerEarnings,
  SellerLedgerEntry,
  SellerWithdrawal,
  DashboardDays,
  EditableSubmission,
  NewOffer,
  NewProduct,
  NewVariant,
  OfferPatch,
  OffersMeta,
  OfferTab,
  ProductHead,
  ProductsMeta,
  SellerDashboard,
  SellerSuggestion,
  Submission,
  SuggestionField,
  SellerSummary,
  SellerOffer,
  SellProduct,
  SubmittedProduct,
  SellerCancelReason,
  SellerShipment,
  SellerShipmentRow,
  ShipmentsMeta,
  ShipmentTab,
  ReportReason,
  SellerPostsMeta,
  SellerQuestion,
  SellerReview,
  StorePatch,
  StoreSettings,
} from "./types";
import { scopeApi, useSellerScope, type SellerScope } from "./scope";
import { OFFER_TABS } from "./types";

export const sellerKeys = {
  all: ["seller"] as const,
  summary: ["seller", "summary"] as const,
  dashboard: (days: DashboardDays) => ["seller", "dashboard", days] as const,
  catalog: (q: string, locale: string, scope: SellerScope) =>
    ["seller", "catalog", scope, locale, q] as const,
  product: (id: string, locale: string, scope: SellerScope) =>
    ["seller", "product", scope, locale, id] as const,
  categoryForm: (slug: string, locale: string) =>
    ["seller", "category-form", locale, slug] as const,
  offers: ["seller", "offers"] as const,
  offerList: (
    scope: SellerScope,
    locale: string,
    tab: OfferTab,
    q: string,
    page: number | "all",
  ) => ["seller", "offers", scope, locale, tab, q, page] as const,
  offerStock: (id: string) => ["seller", "offer-stock", id] as const,
  myProducts: (
    kind: "products" | "suggestions",
    locale: string,
    page: number | "all",
  ) => ["seller", "my-products", kind, locale, page] as const,
  submission: (id: string) => ["seller", "submission", id] as const,
  shipments: ["seller", "shipments"] as const,
  shipmentList: (
    locale: string,
    tab: ShipmentTab,
    q: string,
    page: number | "all",
  ) => ["seller", "shipments", "list", locale, tab, q, page] as const,
  shipment: (id: string, locale: string) =>
    ["seller", "shipments", "one", locale, id] as const,
  earnings: ["seller", "earnings"] as const,
  ledger: (bucket: LedgerBucket, page: number | "all") =>
    ["seller", "earnings", "ledger", bucket, page] as const,
  withdrawals: (page: number | "all") =>
    ["seller", "earnings", "withdrawals", page] as const,
  codes: ["seller", "codes"] as const,
  posts: ["seller", "posts"] as const,
  postList: (locale: string, kind: "reviews" | "questions", search: string) =>
    ["seller", "posts", kind, locale, search] as const,
  codeList: (scope: SellerScope, locale: string, page: number | "all") =>
    ["seller", "codes", scope, "list", locale, page] as const,
  audience: (scope: SellerScope) =>
    ["seller", "codes", scope, "audience"] as const,
  codeScope: (
    scope: SellerScope,
    kind: "category" | "brand",
    q: string,
    locale: string,
  ) => ["seller", "codes", scope, "scope", kind, locale, q] as const,
  store: ["seller", "store"] as const,
};

/** "Sell this" search hits; the last ones stay while the next load. */
export function useCatalogSearch(q: string) {
  const scope = useSellerScope();
  const query = useQuery({
    queryKey: sellerKeys.catalog(q, useLocale(), scope),
    queryFn: ({ signal }) =>
      api.get<CatalogHit[]>(
        `${scopeApi(scope)}/catalog?${new URLSearchParams({ q })}`,
        { signal },
      ),
    enabled: useAllowed() && q.length >= 2,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
  return useHydrationSafe(query);
}

/** The product a seller picked: its axes, variants and the store's offers. */
export function useSellProduct(id: string) {
  const scope = useSellerScope();
  const query = useQuery({
    queryKey: sellerKeys.product(id, useLocale(), scope),
    queryFn: ({ signal }) =>
      api.get<SellProduct>(`${scopeApi(scope)}/catalog/${id}`, { signal }),
    enabled: useAllowed(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** Adds a variant (or a new color) to sell; answers its id. */
export function useAddVariant(productId: string) {
  const queryClient = useQueryClient();
  const base = scopeApi(useSellerScope());
  return useMutation({
    mutationFn: (body: NewVariant) =>
      api.post<{ id: string }>(`${base}/products/${productId}/variants`, body),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["seller", "product"] }),
  });
}

/** Publishes offers, all or none. */
export function useCreateOffers() {
  const queryClient = useQueryClient();
  const base = scopeApi(useSellerScope());
  return useMutation({
    mutationFn: (offers: NewOffer[]) =>
      api.post<{ ids: string[] }>(`${base}/offers`, { offers }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** Only people with a store may ask (PRD §2). */
const useHasStore = () => !!useMe().data?.storeId;
/** The scope's own check: a store, or an admin for Vendora's. */
function useAllowed() {
  const hasStore = useHasStore();
  const isAdmin = useIsAdmin();
  return useSellerScope() === "vendora" ? isAdmin : hasStore;
}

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
/** The wizard's form for a leaf; `admin`: the admin panel's (PRD D26). */
export function useCategoryForm(slug: string | null, admin = false) {
  const allowed = useHasStore();
  const isAdmin = useIsAdmin();
  const query = useQuery({
    queryKey: sellerKeys.categoryForm(slug ?? "", useLocale()),
    queryFn: ({ signal }) =>
      api.get<CategoryForm>(
        admin ? `/admin/categories/${slug}/form` : `/seller/categories/${slug}`,
        { signal },
      ),
    enabled: (admin ? isAdmin : allowed) && !!slug,
    meta: PERSONAL,
    staleTime: 5 * 60_000,
  });
  return useHydrationSafe(query);
}

/** A product photo with a transparent background (PRD §14.8); its URL. */
export const uploadProductPhoto = async (
  file: File,
  onProgress?: (progress: number) => void,
) =>
  (
    await api.upload<{ url: string }>(
      "/uploads/images?kind=product",
      file,
      onProgress,
    )
  ).url;

/** Where the wizard sends: the seller's review, or an admin's product that
 * goes live with Vendora's offers. */
const productsPath = (admin: boolean) =>
  admin ? "/admin/products" : "/seller/products";

/** The duplicate check before sending (`dryRun`): writes nothing. */
export function useCheckProduct(admin = false) {
  return useMutation({
    mutationFn: async (body: NewProduct) =>
      (
        await api.post<{ meta: { possibleDuplicates: ProductHead[] } }>(
          `${productsPath(admin)}?dryRun=1`,
          body,
          { envelope: true },
        )
      ).meta.possibleDuplicates,
  });
}

/** Sends a new product for review, or, as an admin, live. */
export function useCreateProduct(admin = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewProduct) =>
      api.post<SubmittedProduct>(productsPath(admin), body),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: admin ? adminKeys.all : sellerKeys.all,
      }),
  });
}

/** "Translate all" (PRD §4.20): English fields into fa, ar and ckb. */
export const translateAll = (fields: Record<string, string>) =>
  api.post<Record<"fa" | "ar" | "ckb", Record<string, string>>>("/translate", {
    fields,
  });

const offersOptions = (
  scope: SellerScope,
  locale: string,
  tab: OfferTab,
  q: string,
  page: number | null,
) =>
  infiniteQueryOptions({
    queryKey: sellerKeys.offerList(scope, locale, tab, q, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<SellerOffer, OffersMeta>(
        `${scopeApi(scope)}/offers?${new URLSearchParams({ tab, q, page: String(pageParam) })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    meta: PERSONAL,
  });

/** My offers in a tab: one page on desktop (`page`), every page so far on
 * phones (`null`, the next on scroll). Once it is here, the other tabs'
 * first page loads too, so switching tabs shows rows at once. */
export function useSellerOffers(
  tab: OfferTab,
  q: string,
  page: number | null,
  on: boolean,
) {
  const locale = useLocale();
  const scope = useSellerScope();
  const queryClient = useQueryClient();
  const enabled = useAllowed() && on;
  const query = useInfiniteQuery({
    ...offersOptions(scope, locale, tab, q, page),
    enabled,
    placeholderData: keepPreviousData,
  });
  const loaded = enabled && query.isSuccess && !query.isPlaceholderData;
  useEffect(() => {
    if (!loaded) return;
    for (const other of OFFER_TABS) {
      if (other === tab) continue;
      // The first page: a page number of another tab may not exist.
      void queryClient.prefetchInfiniteQuery({
        ...offersOptions(scope, locale, other, q, page === null ? null : 1),
        staleTime: 30_000,
      });
    }
  }, [loaded, scope, locale, tab, q, page, queryClient]);
  return query;
}

/** Puts the offer the server answered with in every loaded list, so the row
 * shows it at once; the refetch then brings the counts. */
function useOfferSaved() {
  const queryClient = useQueryClient();
  return (offer: SellerOffer) => {
    queryClient.setQueriesData<{ pages: { data: SellerOffer[] }[] }>(
      { queryKey: sellerKeys.offers },
      (old) =>
        old && {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            data: p.data.map((o) => (o.id === offer.id ? offer : o)),
          })),
        },
    );
    void queryClient.invalidateQueries({ queryKey: sellerKeys.all });
  };
}

/** Edits an offer (the dialog, pause / resume). */
export function useUpdateOffer() {
  const saved = useOfferSaved();
  const base = scopeApi(useSellerScope());
  return useMutation({
    mutationFn: ({ id, ...patch }: OfferPatch & { id: string }) =>
      api.patch<SellerOffer>(`${base}/offers/${id}`, patch),
    onSuccess: saved,
  });
}

/** The row's − / + stepper: one unit per press, shown at once (the cached
 * row moves before the server answers, back on an error); the last press
 * refetches the truth. */
export function useStepStock(id: string) {
  const queryClient = useQueryClient();
  const base = scopeApi(useSellerScope());
  const key = sellerKeys.offerStock(id);
  const bump = (by: number) =>
    queryClient.setQueriesData<{ pages: { data: SellerOffer[] }[] }>(
      { queryKey: sellerKeys.offers },
      (old) =>
        old && {
          ...old,
          pages: old.pages.map((p) => ({
            ...p,
            data: p.data.map((o) =>
              o.id === id ? { ...o, stock: o.stock + by } : o,
            ),
          })),
        },
    );
  return useMutation({
    mutationKey: key,
    mutationFn: (stockBy: 1 | -1) =>
      api.patch<SellerOffer>(`${base}/offers/${id}`, { stockBy }),
    onMutate: async (by) => {
      // A refetch on its way would bring back the count before this press.
      await queryClient.cancelQueries({ queryKey: sellerKeys.offers });
      bump(by);
    },
    onError: (_error, by) => bump(-by),
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: key }) === 1) {
        void queryClient.invalidateQueries({ queryKey: sellerKeys.all });
      }
    },
  });
}

export function useDeleteOffer() {
  const queryClient = useQueryClient();
  const base = scopeApi(useSellerScope());
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`${base}/offers/${id}`),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** Pause, resume or delete many; what changed comes back, for Undo. */
export const bulkOffers = (
  body: { ids: string[]; action: BulkAction },
  scope: SellerScope,
) => api.post<BulkResult>(`${scopeApi(scope)}/offers/bulk`, body);

/** Undo of a delete: deleted offers come back for 10 minutes. */
export const restoreOffers = (ids: string[], scope: SellerScope) =>
  api.post<{ restored: number }>(`${scopeApi(scope)}/offers/restore`, { ids });

export function useBulkOffers() {
  const queryClient = useQueryClient();
  const scope = useSellerScope();
  return useMutation({
    mutationFn: (body: { ids: string[]; action: BulkAction }) =>
      bulkOffers(body, scope),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** A My products tab: one page on desktop (`page`), every page so far on
 * phones (`null`, the next on scroll). `kind` is the endpoint. */
export function useMyProducts<K extends "products" | "suggestions">(
  kind: K,
  page: number | null,
  on: boolean,
) {
  const locale = useLocale();
  return useInfiniteQuery({
    queryKey: sellerKeys.myProducts(kind, locale, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<
        K extends "products" ? Submission : SellerSuggestion,
        ProductsMeta
      >(`/seller/${kind}?page=${pageParam}`, { signal }),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useHasStore() && on,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

/** A submission as the wizard edits it ("Edit and send again"). */
export function useEditableSubmission(id: string | undefined) {
  const query = useQuery({
    queryKey: sellerKeys.submission(id ?? ""),
    queryFn: ({ signal }) =>
      api.get<EditableSubmission>(`/seller/products/${id}`, { signal }),
    enabled: useHasStore() && !!id,
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** Sends a pending or rejected submission again, edited. */
export function useResubmitProduct(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewProduct) =>
      api.patch<SubmittedProduct>(`/seller/products/${id}`, body),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** "Suggest an edit" on a live product the store sells. */
export function useSuggestEdit(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { field: SuggestionField; text: string }) =>
      api.post<{ id: string; status: "pending" | "approved" }>(
        `/seller/products/${productId}/suggestions`,
        body,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** Shipments in a tab: one page on desktop (`page`), every page so far on
 * phones (`null`, the next on scroll). */
export function useSellerShipments(
  tab: ShipmentTab,
  q: string,
  page: number | null,
  on: boolean,
) {
  const locale = useLocale();
  return useInfiniteQuery({
    queryKey: sellerKeys.shipmentList(locale, tab, q, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<SellerShipmentRow, ShipmentsMeta>(
        `/seller/shipments?${new URLSearchParams({ tab, q, page: String(pageParam) })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useHasStore() && on,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

/** Whose shipments (PRD §7.3): see `SellerScope`. */
export type ShipmentScope = SellerScope;
const shipmentsPath = (scope: ShipmentScope) =>
  scope === "vendora" ? "/admin/vendora/shipments" : "/seller/shipments";

export function useSellerShipment(id: string, scope: ShipmentScope = "seller") {
  const hasStore = useHasStore();
  const isAdmin = useIsAdmin();
  const query = useQuery({
    queryKey: sellerKeys.shipment(id, useLocale()),
    queryFn: ({ signal }) =>
      api.get<SellerShipment>(`${shipmentsPath(scope)}/${id}`, { signal }),
    enabled: scope === "vendora" ? isAdmin : hasStore,
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** The shipment actions: each answers with the shipment as it is now. */
export function useShipmentAction(id: string, scope: ShipmentScope = "seller") {
  const queryClient = useQueryClient();
  const locale = useLocale();
  return useMutation({
    mutationFn: (
      action:
        | {
            kind: "status";
            status: "checking" | "sending" | "delivered";
            trackingNumber?: string;
          }
        | { kind: "tracking"; trackingNumber: string }
        | { kind: "cancel"; reason: SellerCancelReason },
    ) => {
      const path = `${shipmentsPath(scope)}/${id}`;
      if (action.kind === "tracking") {
        return api.patch<SellerShipment>(`${path}/tracking`, {
          trackingNumber: action.trackingNumber,
        });
      }
      const { kind, ...body } = action;
      return api.post<SellerShipment>(`${path}/${kind}`, body);
    },
    onSuccess: (shipment) => {
      queryClient.setQueryData(sellerKeys.shipment(id, locale), shipment);
      // The lists, the tab counts and the sidebar badge.
      void queryClient.invalidateQueries({ queryKey: sellerKeys.all });
      if (scope === "vendora") {
        void queryClient.invalidateQueries({ queryKey: adminKeys.orders });
      }
    },
  });
}

/** A fresh number to prefill the tracking dialog with. */
export const fetchTrackingNumber = (scope: ShipmentScope = "seller") =>
  api
    .get<{ trackingNumber: string }>(
      scope === "vendora"
        ? "/admin/vendora/tracking-number"
        : "/seller/tracking-number",
    )
    .then((d) => d.trackingNumber);

export function useSellerEarnings() {
  const query = useQuery({
    queryKey: sellerKeys.earnings,
    queryFn: ({ signal }) =>
      api.get<SellerEarnings>("/seller/earnings", { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** One page on desktop (`page`), every page so far on phones (`null`). */
function usePagedList<Row, Meta extends PageMeta>(
  queryKey: readonly unknown[],
  path: string,
  params: Record<string, string>,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      api.list<Row, Meta>(
        `${path}?${new URLSearchParams({ ...params, page: String(pageParam) })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useAllowed() && on,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

export const useSellerLedger = (
  bucket: LedgerBucket,
  page: number | null,
  on: boolean,
) =>
  usePagedList<SellerLedgerEntry, LedgerMeta>(
    sellerKeys.ledger(bucket, page ?? "all"),
    "/seller/earnings/ledger",
    { bucket },
    page,
    on,
  );

export const useSellerWithdrawals = (page: number | null, on: boolean) =>
  usePagedList<SellerWithdrawal, PageMeta>(
    sellerKeys.withdrawals(page ?? "all"),
    "/seller/withdrawals",
    {},
    page,
    on,
  );

/** "Request payout": `key` stays the same for one dialog, so a retry is the
 * same withdrawal. */
export function useRequestWithdrawal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      key,
      ...body
    }: {
      key: string;
      amount: number;
      holderName: string;
      iban: string;
    }) =>
      api.post<SellerWithdrawal>("/seller/withdrawals", body, {
        headers: { "Idempotency-Key": key },
      }),
    // The balances, the lists and the sidebar strip.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** The store's codes, or the platform's in the admin panel (10L). */
const codesApi = (scope: SellerScope) =>
  scope === "vendora" ? "/admin/discount-codes" : "/seller/discount-codes";

export const useSellerCodes = (page: number | null, on: boolean) => {
  const scope = useSellerScope();
  return usePagedList<SellerCode, CodesMeta>(
    sellerKeys.codeList(scope, useLocale(), page ?? "all"),
    codesApi(scope),
    {},
    page,
    on,
  );
};

/** Past buyers (every buyer, for a platform code) with promotions on: who
 * an announcement reaches. */
export function useCodeAudience(on: boolean) {
  const scope = useSellerScope();
  return useQuery({
    queryKey: sellerKeys.audience(scope),
    queryFn: ({ signal }) =>
      api.get<{ count: number }>(`${codesApi(scope)}/audience`, { signal }),
    enabled: useAllowed() && on,
    meta: PERSONAL,
  });
}

/** The store's own categories or brands matching `q`; the last stay while
 * the next load. */
export function useCodeScope(
  kind: "category" | "brand",
  q: string,
  on: boolean,
) {
  const scope = useSellerScope();
  return useQuery({
    queryKey: sellerKeys.codeScope(scope, kind, q, useLocale()),
    queryFn: ({ signal }) =>
      api.get<ScopeOption[]>(
        `${codesApi(scope)}/scope?${new URLSearchParams({ kind, q })}`,
        { signal },
      ),
    enabled: useAllowed() && on,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

type CodeAction =
  | { kind: "create"; body: CodeInput }
  | { kind: "update"; id: string; body: Partial<CodeInput> }
  | { kind: "announce"; id: string }
  | { kind: "delete"; id: string };

/** Every change to a code; each refreshes the list. */
export function useCodeAction() {
  const queryClient = useQueryClient();
  const base = codesApi(useSellerScope());
  return useMutation({
    mutationFn: (action: CodeAction) =>
      action.kind === "create"
        ? api.post<SellerCode>(base, action.body)
        : action.kind === "update"
          ? api.patch<SellerCode>(`${base}/${action.id}`, action.body)
          : action.kind === "announce"
            ? api.post<SellerCode>(`${base}/${action.id}/announce`, {})
            : api.delete<null>(`${base}/${action.id}`),
    // The dashboard's checklist has a code step too.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: sellerKeys.all }),
  });
}

/** Reviews & questions: one page on desktop (`page`), every page so far on
 * phones (`null`). `filters` are the endpoint's query, empty ones left out. */
export function useSellerPosts<K extends "reviews" | "questions">(
  kind: K,
  filters: Record<string, string>,
  page: number | null,
  on: boolean,
) {
  const locale = useLocale();
  const search = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value),
  );
  return useInfiniteQuery({
    queryKey: sellerKeys.postList(
      locale,
      kind,
      `${search.toString()}&${page ?? "all"}`,
    ),
    queryFn: ({ pageParam, signal }) => {
      const at = new URLSearchParams(search);
      at.set("page", String(pageParam));
      return api.list<
        K extends "reviews" ? SellerReview : SellerQuestion,
        SellerPostsMeta
      >(`/seller/${kind}?${at.toString()}`, { signal });
    },
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: useHasStore() && on,
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

/** Flags a post for the admins; it stays up until one acts. */
export function useReportPost() {
  return useMutation({
    mutationFn: (body: {
      targetType: "review" | "question" | "answer";
      targetId: string;
      reason: ReportReason;
      note?: string;
    }) => api.post<{ id: string }>("/seller/reports", body),
  });
}

export function useStoreSettings() {
  const query = useQuery({
    queryKey: sellerKeys.store,
    queryFn: ({ signal }) =>
      api.get<StoreSettings>("/seller/store", { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
  });
  return useHydrationSafe(query);
}

/** Saves what changed; a new logo file is uploaded first. */
export function useSaveStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      logoFile,
      ...patch
    }: StorePatch & { logoFile?: File }) =>
      api.patch<StoreSettings>("/seller/store", {
        ...patch,
        ...(logoFile && {
          logo: (
            await api.upload<{ url: string }>(
              "/uploads/images?kind=logo",
              logoFile,
            )
          ).url,
        }),
      }),
    onSuccess: (store) => {
      queryClient.setQueryData(sellerKeys.store, store);
      // The sidebar's name and logo.
      void queryClient.invalidateQueries({ queryKey: sellerKeys.summary });
    },
  });
}

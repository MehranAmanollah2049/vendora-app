import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { useHydrated } from "~/hooks/use-hydrated";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";
import type { DashboardDays } from "~/modules/seller/types";

import type {
  AdminDashboard,
  AdminOrder,
  AdminOrderRow,
  AdminOrdersMeta,
  AdminShipmentRow,
  AdminSummary,
  OrderView,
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

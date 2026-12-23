import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useHydrated } from "~/hooks/use-hydrated";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";

import type { DashboardDays, SellerDashboard, SellerSummary } from "./types";

export const sellerKeys = {
  all: ["seller"] as const,
  summary: ["seller", "summary"] as const,
  dashboard: (days: DashboardDays) => ["seller", "dashboard", days] as const,
};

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

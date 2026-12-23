import { keepPreviousData, useQuery } from "@tanstack/react-query";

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

/** The panel frame on every seller page: the store, the balance, the badges. */
export function useSellerSummary() {
  return useQuery({
    queryKey: sellerKeys.summary,
    queryFn: ({ signal }) =>
      api.get<SellerSummary>("/seller/summary", { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
  });
}

/** The dashboard of the last `days`; the other period stays on screen while
 * it loads. */
export function useSellerDashboard(days: DashboardDays) {
  return useQuery({
    queryKey: sellerKeys.dashboard(days),
    queryFn: ({ signal }) =>
      api.get<SellerDashboard>(`/seller/dashboard?days=${days}`, { signal }),
    enabled: useHasStore(),
    meta: PERSONAL,
    placeholderData: keepPreviousData,
  });
}

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useHydrated } from "~/hooks/use-hydrated";
import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { useMe } from "~/modules/auth/queries";
import type { DashboardDays } from "~/modules/seller/types";

import type { AdminDashboard, AdminSummary } from "./types";

export const adminKeys = {
  all: ["admin"] as const,
  summary: ["admin", "summary"] as const,
  dashboard: (days: DashboardDays) => ["admin", "dashboard", days] as const,
};

/** Only admins may ask (PRD §2). */
const useIsAdmin = () => useMe().data?.role === "admin";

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

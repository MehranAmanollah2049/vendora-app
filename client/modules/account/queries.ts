import { useQuery } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { isMember } from "~/modules/lists/queries";

/** `GET /me/summary` (PRD §7.3): the wallet in cents and the order tiles. */
export type AccountSummary = {
  balance: number;
  orders: {
    inProgress: number;
    unpaid: number;
    delivered: number;
    cancelled: number;
  };
};

export const accountKeys = { summary: ["account-summary"] as const };

/** What the panel's badges and tiles show. `wallet.updated` and
 * `order.updated` keep it live. */
export function useAccountSummary() {
  return useQuery({
    queryKey: accountKeys.summary,
    queryFn: ({ signal }) => api.get<AccountSummary>("/me/summary", { signal }),
    enabled: isMember,
    meta: PERSONAL,
  });
}

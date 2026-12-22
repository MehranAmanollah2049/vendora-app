import { useQuery } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { isMember } from "~/modules/lists/queries";

import { walletKeys } from "./keys";

/** The signed-in person's wallet, in cents. `wallet.updated` keeps it live. */
export function useWallet() {
  return useQuery({
    queryKey: walletKeys.all,
    queryFn: ({ signal }) =>
      api.get<{ balance: number }>("/wallet", { signal }),
    enabled: isMember,
    meta: PERSONAL,
  });
}

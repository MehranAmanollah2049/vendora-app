import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { accountKeys } from "~/modules/account/queries";
import { isMember } from "~/modules/lists/queries";

import { walletKeys } from "./keys";
import type {
  Deposit,
  Transaction,
  TransactionsMeta,
  TransactionPeriod,
  TransactionType,
  Wallet,
} from "./types";

/** The signed-in person's wallet, in cents. `wallet.updated` keeps it live. */
export function useWallet() {
  return useQuery({
    queryKey: walletKeys.all,
    queryFn: ({ signal }) => api.get<Wallet>("/wallet", { signal }),
    enabled: isMember,
    meta: PERSONAL,
  });
}

/** The Transactions list: page `page` on desktop, or with `page` `null`
 * (phones) the pages loaded so far, the next one on demand. Another filter
 * or page shows its skeleton while it loads (owner, 2026-12-22). */
export function useTransactions(
  type: TransactionType,
  period: TransactionPeriod,
  page: number | null,
  on: boolean,
) {
  return useInfiniteQuery({
    queryKey: walletKeys.transactions(type, period, page ?? "all"),
    queryFn: ({ pageParam, signal }) =>
      api.list<Transaction, TransactionsMeta>(
        `/wallet/transactions?${new URLSearchParams({ type, period, page: String(pageParam) })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: on && isMember,
    meta: PERSONAL,
  });
}

/** "Top up": opens the test payment page. A new key each press; a retry of
 * the same press is the same top-up. */
export const useDeposit = () =>
  useMutation({
    mutationFn: async (amount: number) => {
      const { paymentUrl } = await api.post<{
        deposit: Deposit;
        paymentUrl?: string;
      }>(
        "/wallet/deposits",
        { amount },
        { headers: { "Idempotency-Key": crypto.randomUUID() } },
      );
      if (paymentUrl) window.location.assign(paymentUrl);
    },
  });

/** Every 3 s, this many times. */
const VERIFY_TRIES = 6;

/** Back from the payment page: asks the gateway until the top-up is paid, as
 * the webhook can be late. `failed`: the page said the card failed, which is
 * recorded once. `gaveUp`: it still wasn't paid. */
export function useVerifyDeposit(id: string | null, failed: boolean) {
  const client = useQueryClient();
  // Not under `walletKeys`: refreshing the wallet mustn't ask again.
  const queryKey = ["deposit-verify", id, failed];
  const { data } = useQuery({
    queryKey,
    queryFn: async () => {
      const { deposit } = await api.post<{ deposit: Deposit }>(
        `/wallet/deposits/${id}/verify`,
        failed ? { failed: true } : {},
      );
      if (deposit.status !== "pending") {
        // The sidebar's balance and the Wallet nav value come from the summary.
        void client.invalidateQueries({ queryKey: walletKeys.all });
        void client.invalidateQueries({ queryKey: accountKeys.summary });
      }
      const last = client.getQueryData<{ tries: number }>(queryKey);
      return { deposit, tries: (last?.tries ?? 0) + 1 };
    },
    enabled: !!id && isMember,
    refetchInterval: ({ state }) =>
      state.data?.deposit.status === "pending" &&
      (state.data.tries ?? 0) < VERIFY_TRIES
        ? 3000
        : false,
    meta: PERSONAL,
  });
  return {
    deposit: data?.deposit,
    gaveUp: data?.deposit.status === "pending" && data.tries >= VERIFY_TRIES,
  };
}

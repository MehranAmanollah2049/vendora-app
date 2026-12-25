import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { accountKeys } from "~/modules/account/queries";
import { cartKeys, linesOf } from "~/modules/cart/queries";
import { isMember } from "~/modules/lists/queries";
import type { Cart } from "~/modules/cart/types";
import { walletKeys } from "~/modules/wallet/keys";

import { orderKeys } from "./keys";
import type {
  ActiveOrder,
  CancelReason,
  CheckoutInput,
  CheckoutResult,
  Discount,
  Order,
  OrderCard,
  OrderDetail,
  OrdersMeta,
  OrderTab,
} from "./types";

/** The lines an order is made of. */
export const itemsOf = (cart: Cart | undefined) =>
  linesOf(cart)
    .filter((l) => l.stock > 0)
    .map(({ offerId, qty, price }) => ({ offerId, qty, price }));

/** What `code` takes off the cart, worked out again whenever the cart
 * changes. Its error says why the code can't be used. */
export function useDiscount(code: string | null, cart: Cart | undefined) {
  return useQuery({
    queryKey: ["discount", code, itemsOf(cart)],
    queryFn: () => api.post<Discount>("/cart/discount", { code }),
    enabled: !!code && !!cart,
    // The same code for the cart as it was: the total doesn't jump up and
    // down.
    placeholderData: (last) => (last?.code === code ? last : undefined),
    meta: PERSONAL,
  });
}

const ATTEMPT = "checkout";

/** The same order again keeps its key, also after coming back from the payment
 * page: it leads to the order that waits, not to a second one. */
function keyOf(body: string): string {
  const key = crypto.randomUUID();
  try {
    const last = JSON.parse(sessionStorage.getItem(ATTEMPT) ?? "null") as {
      body: string;
      key: string;
    } | null;
    if (last?.body === body) return last.key;
    sessionStorage.setItem(ATTEMPT, JSON.stringify({ body, key }));
  } catch {
    // Storage is blocked: every press is a new order.
  }
  return key;
}

/** The attempt is over: the same items again make a new order. */
export function forgetCheckout() {
  try {
    sessionStorage.removeItem(ATTEMPT);
  } catch {
    // Nothing was kept.
  }
}

async function checkout(input: CheckoutInput): Promise<CheckoutResult> {
  const send = () =>
    api.post<CheckoutResult>("/checkout", input, {
      headers: { "Idempotency-Key": keyOf(JSON.stringify(input)) },
    });
  const result = await send();
  if (result.paymentUrl) return result;
  // Whatever comes next is another order.
  forgetCheckout();
  // The order that waited for a card is over: this is a new one. Unless it
  // was paid on the page meanwhile: then it is done.
  const over =
    input.paymentMethod === "gateway" &&
    input.total > 0 &&
    result.order.status !== "paid" &&
    // Still decided by the gateway: that order goes on, no second one.
    result.order.paymentStatus !== "processing";
  return over ? send() : result;
}

export const useCheckout = () => useMutation({ mutationFn: checkout });

export const useOrder = (id: string) =>
  useQuery({
    queryKey: orderKeys.one(id, useLocale()),
    queryFn: async () =>
      (await api.get<{ order: OrderDetail }>(`/orders/${id}`)).order,
    enabled: !!id,
    meta: PERSONAL,
  });

/** The newest paid orders and where each shipment is (the dashboard). */
export const useActiveOrders = () =>
  useQuery({
    queryKey: orderKeys.active(useLocale()),
    queryFn: ({ signal }) =>
      api.get<ActiveOrder[]>("/me/active-orders", { signal }),
    enabled: isMember,
    meta: PERSONAL,
  });

/** Every 3 s, this many times. */
export const VERIFY_TRIES = 6;

/** Asks the gateway while a card payment is waited for, as the webhook can be
 * late (PRD §4.9 step 7). `gaveUp`: it still wasn't paid. */
export function useVerify(id: string, on: boolean) {
  const client = useQueryClient();
  // Not under `orderKeys`: refreshing the order mustn't ask again.
  const queryKey = ["order-verify", id];
  const { data } = useQuery({
    queryKey,
    queryFn: async () => {
      const { order } = await api.post<{ order: Order }>(
        `/orders/${id}/payment/verify`,
      );
      // Paid or over, or the gateway still decides: nothing to ask again.
      const settled =
        order.status !== "pending_payment" ||
        order.paymentStatus === "processing";
      if (settled) void client.invalidateQueries({ queryKey: orderKeys.all });
      const last = client.getQueryData<{ tries: number }>(queryKey);
      return { order, tries: (last?.tries ?? 0) + 1 };
    },
    enabled: on,
    refetchInterval: ({ state }) =>
      state.data?.order.paymentStatus !== "processing" &&
      (state.data?.tries ?? 0) < VERIFY_TRIES
        ? 3000
        : false,
    meta: PERSONAL,
  });
  return { gaveUp: (data?.tries ?? 0) >= VERIFY_TRIES };
}

export function useCancelOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/orders/${id}/cancel`),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: orderKeys.all }),
        // Its stock is back.
        client.invalidateQueries({ queryKey: cartKeys.all }),
      ]),
  });
}

/** Stops a paid shipment before it is sent; its money goes back to the
 * wallet. The answer is the order as it is now. */
export function useCancelShipment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: CancelReason }) =>
      api.post<{ order: OrderDetail }>(`/shipments/${id}/cancel`, { reason }),
    // The wallet and the tiles follow from their realtime events too.
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: orderKeys.all }),
        client.invalidateQueries({ queryKey: walletKeys.all }),
        client.invalidateQueries({ queryKey: accountKeys.summary }),
      ]),
  });
}

/** The Orders page's list: page `page` of the tab on desktop, or with `page`
 * `null` (phones) the pages loaded so far, the next one on demand. A new
 * tab, search or page shows its skeleton while it loads (owner, 2026-12-22). */
export function useMyOrders(
  tab: OrderTab,
  q: string,
  page: number | null,
  on: boolean,
) {
  const key = orderKeys.list(useLocale(), tab, q, page ?? "all");
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam, signal }) =>
      api.list<OrderCard, OrdersMeta>(
        `/me/orders?${new URLSearchParams({ tab, q, page: String(pageParam) })}`,
        { signal },
      ),
    initialPageParam: page ?? 1,
    getNextPageParam: ({ meta }) =>
      page === null && meta.page < meta.totalPages ? meta.page + 1 : undefined,
    enabled: on && isMember,
    meta: PERSONAL,
  });
}

/** "Pay $X" on an unpaid order: the page to pay it on, or none when it was
 * paid meanwhile or is over. */
/** Puts a code on an unpaid order, or takes it off with `null` (PRD §7);
 * done once the order shows it. */
export function useOrderCode(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string | null) =>
      code === null
        ? api.delete(`/orders/${id}/discount`)
        : api.put(`/orders/${id}/discount`, { code }),
    onSuccess: () => client.invalidateQueries({ queryKey: orderKeys.all }),
  });
}

export function useRetryPayment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<CheckoutResult>(`/orders/${id}/payment/retry`),
    onSuccess: ({ paymentUrl }) => {
      if (paymentUrl) window.location.assign(paymentUrl);
      else void client.invalidateQueries({ queryKey: orderKeys.all });
    },
  });
}

import { useMutation, useQuery } from "@tanstack/react-query";

import { api } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { linesOf } from "~/modules/cart/queries";
import type { Cart } from "~/modules/cart/types";

import type { CheckoutInput, CheckoutResult, Discount } from "./types";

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

function forget() {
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
  forget();
  // The order that waited for a card is over: this is a new one.
  const over = input.paymentMethod === "gateway" && input.total > 0;
  return over ? send() : result;
}

export const useCheckout = () => useMutation({ mutationFn: checkout });

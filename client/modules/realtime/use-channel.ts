"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import { accountKeys } from "~/modules/account/queries";
import { adminKeys } from "~/modules/admin/queries";
import { authKeys } from "~/modules/auth/queries";
import { cartKeys } from "~/modules/cart/queries";
import { orderKeys } from "~/modules/orders/keys";
import { requestKeys } from "~/modules/requests/keys";
import { sellerKeys } from "~/modules/seller/queries";
import { notificationKeys } from "~/modules/notifications/keys";
import { reviewKeys } from "~/modules/reviews/queries";
import { walletKeys } from "~/modules/wallet/keys";

import { listen } from "./client";

/** What each event makes stale (PRD §8.1). Events never write to the cache:
 * the API stays the one source of truth. */
const STALE: Record<string, readonly QueryKey[]> = {
  // A post approved, rejected or hidden tells its author (PRD §4.15.1).
  "notification.created": [notificationKeys.all, reviewKeys.mine()],
  // The author's post was translated: "Translated · Show original" shows up.
  "review.updated": [["reviews"]],
  "qa.updated": [["questions"], reviewKeys.mine()],
  // An admin or auto-process decided the author's post: their lists and the
  // product page, even with that notification category off (PRD §4.13).
  "post.updated": [["reviews"], ["questions"], reviewKeys.mine()],
  "wallet.updated": [walletKeys.all, accountKeys.summary],
  // Paid: what was bought has left the cart.
  "order.updated": [cartKeys.all, orderKeys.all, accountKeys.summary],
  // Approved: the new panel shows in the menu without a reload (PRD §4.23).
  "request.updated": [requestKeys.all, authKeys.me()],
  "me.updated": [authKeys.me()],
  // The store's channel: the lists, a shipment's page, the badges (9F).
  "shipment.created": [sellerKeys.all],
  "shipment.updated": [sellerKeys.all],
  // A withdrawal made or decided (9G, 10M).
  "withdrawal.updated": [sellerKeys.all],
  // A product or an edit suggestion of the store's was decided (10C, 10D).
  "product.updated": [sellerKeys.all],
  // Suspended or active again (10K): the panel and its offers.
  "store.updated": [sellerKeys.all, authKeys.me()],
  // `private-admins`: a queue item came, moved or left, by anyone (PRD §4.13).
  "queue.updated": [adminKeys.all],
};

/** Keeps the cache fresh from a channel's events; `null` listens to nothing.
 * `onEvent` is for anything more than a refetch. */
export function useChannel(
  channel: string | null,
  onEvent?: (event: string, data: { id?: string }) => void,
) {
  const queryClient = useQueryClient();
  const handle = useEffectEvent((event: string, data: unknown) => {
    for (const queryKey of STALE[event] ?? []) {
      void queryClient.invalidateQueries({ queryKey });
    }
    onEvent?.(event, (data ?? {}) as { id?: string });
  });
  useEffect(() => {
    if (channel) return listen(channel, (event, data) => handle(event, data));
  }, [channel]);
}

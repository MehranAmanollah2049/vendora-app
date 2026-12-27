import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { toast } from "sonner";

import { useHydrated } from "~/hooks/use-hydrated";
import { useRouter } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { api, ApiError } from "~/lib/api-client";
import { PERSONAL } from "~/lib/query-client";
import { withReturnTo } from "~/modules/auth/return-to";
import { useErrorText } from "~/modules/auth/use-error-text";
import { isMember, listKeys } from "~/modules/lists/queries";
import { TOAST_MS } from "~/ui/sonner";

import {
  guestItems,
  guestStore,
  MAX_LINES,
  setGuestItems,
  withMore,
} from "./guest-cart";
import type { Cart, CartLine, GuestItem, SavedLine } from "./types";

export const cartKeys = {
  all: ["cart"] as const,
  of: (locale: string) => [...cartKeys.all, locale] as const,
};

const EMPTY: Cart = {
  shipments: [],
  totals: { itemCount: 0, items: 0, discount: 0, shipping: 0, total: 0 },
  freeShippingOver: null,
  saved: [],
};

const previewGuest = (items: GuestItem[]) =>
  items.length > 0
    ? api.post<Cart>("/cart/preview", { items })
    : Promise.resolve(EMPTY);

/** Whoever has just signed in, and however: the cart of this device joins
 * theirs the first time theirs is read. */
async function readCart(): Promise<Cart> {
  const items = guestItems();
  if (!isMember()) return previewGuest(items);
  if (items.length === 0) return api.get<Cart>("/cart");
  // Emptied first: another tab must not add the same items again.
  setGuestItems([]);
  try {
    return await api.post<Cart>("/cart/merge", { items });
  } catch (error) {
    setGuestItems(items);
    throw error;
  }
}

/** The cart, a guest's or the signed-in person's, checked again on every page
 * (PRD §4.8). `undefined` until it is known. */
export function useCart() {
  const hydrated = useHydrated();
  // Hears of changes in other tabs; `readCart` reads it.
  guestStore.useValue((text) => text);
  const query = useQuery({
    queryKey: cartKeys.of(useLocale()),
    queryFn: readCart,
    staleTime: 0,
    meta: PERSONAL,
  });
  // A part of the page that arrives late has to match its HTML first.
  return { ...query, cart: hydrated ? query.data : undefined };
}

export const linesOf = (cart: Cart | undefined): CartLine[] =>
  cart?.shipments.flatMap((s) => s.lines) ?? [];

/** What the cart icon counts: also the lines that can't be bought any more,
 * once each. */
export const badgeCount = (cart: Cart | undefined): number =>
  linesOf(cart).reduce((n, l) => n + (l.stock > 0 ? l.qty : 1), 0);

/** "iPhone 17 · Black · 256 GB". */
export const nameOf = ({ product, variant }: SavedLine): string =>
  [product.title, variant.label].filter(Boolean).join(" · ");

/** `undo`: takes back the change before it, so it isn't undone itself. */
type Change = { undo?: boolean } & (
  | { type: "add"; offerId: string; qty: number; price: number; name: string }
  | { type: "qty"; offerId: string; qty: number }
  | { type: "remove" | "save"; line: CartLine }
  | { type: "move"; line: SavedLine; qty: number; joined: boolean }
);

function sendMember(change: Change): Promise<Cart> {
  switch (change.type) {
    case "add": {
      const { offerId, qty } = change;
      return api.post("/cart/items", { offerId, qty });
    }
    case "qty":
      return api.patch(`/cart/items/${change.offerId}`, { qty: change.qty });
    case "remove":
      return api.delete(`/cart/items/${change.line.offerId}`);
    case "save":
      return api.post(`/cart/items/${change.line.offerId}/save`);
    case "move":
      return api.post(`/cart/saved/${change.line.offerId}/move`, {
        qty: change.qty,
      });
  }
}

/** Saving for later needs an account: guests never get here with it. */
async function sendGuest(change: Change): Promise<Cart> {
  const items = guestItems();
  if (change.type === "add") {
    const { offerId, qty, price } = change;
    const more = withMore(items, { offerId, qty, price });
    if (more.length > MAX_LINES) {
      throw new ApiError({ status: 409, code: "CONFLICT", message: "Full" });
    }
    setGuestItems(more);
  } else if (change.type === "qty") {
    const { offerId, qty } = change;
    setGuestItems(
      items.map((i) => (i.offerId === offerId ? { ...i, qty } : i)),
    );
  } else if (change.type === "remove") {
    setGuestItems(items.filter((i) => i.offerId !== change.line.offerId));
  }
  try {
    return await previewGuest(guestItems());
  } catch (error) {
    // Said to have failed, so it hasn't happened.
    setGuestItems(items);
    throw error;
  }
}

/** What is already sure before the answer: the lines and their count. The
 * money comes from the server. */
function expected(cart: Cart, change: Change): Cart {
  if (change.type === "add" || change.type === "move") return cart;
  const id = change.type === "qty" ? change.offerId : change.line.offerId;
  const shipments = cart.shipments
    .map((s) => ({
      ...s,
      lines: s.lines.flatMap((l) =>
        l.offerId !== id
          ? [l]
          : change.type === "qty"
            ? [{ ...l, qty: change.qty }]
            : [],
      ),
    }))
    .filter((s) => s.lines.length > 0);
  const itemCount = shipments
    .flatMap((s) => s.lines)
    .reduce((n, l) => n + (l.stock > 0 ? l.qty : 0), 0);
  return { ...cart, shipments, totals: { ...cart.totals, itemCount } };
}

/** Everything that changes the cart, with its toasts (PRD §14.9). */
export function useCartActions() {
  const client = useQueryClient();
  const key = cartKeys.of(useLocale());
  const t = useT("cart");
  const router = useRouter();
  const errorText = useErrorText();

  const { mutate, isPending, variables } = useMutation({
    mutationKey: cartKeys.all,
    // One after the other, in the order they were made.
    scope: { id: "cart" },
    // No bar at the top of the page: the change shows where it was made (owner,
    // 2026-12-21).
    mutationFn: (change: Change) =>
      (isMember() ? sendMember : sendGuest)(change),
    onMutate: async (change) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Cart>(key, (cart) => cart && expected(cart, change));
    },
    onSuccess: (cart, change) => {
      // With more changes on their way this answer is already old.
      if (client.isMutating({ mutationKey: cartKeys.all }) === 1) {
        client.setQueryData(key, cart);
      }
      if (change.type === "save" || change.type === "move") {
        void client.invalidateQueries({ queryKey: listKeys.all });
      }
      announce(change);
    },
    onError: (error) => {
      const code = error instanceof ApiError ? error.code : undefined;
      toast.error(
        code === "OUT_OF_STOCK"
          ? t("outOfStock")
          : code === "CONFLICT"
            ? t("full")
            : errorText(error),
        { duration: TOAST_MS.error },
      );
      void client.invalidateQueries({ queryKey: cartKeys.all });
    },
  });

  function announce(change: Change) {
    if (change.type === "qty") return;
    if (change.undo) {
      // Back on the saved row, where it can be seen.
      if (change.type === "add" || change.type === "move") {
        toast.success(t("back"));
      }
      return;
    }
    if (change.type === "add") {
      toast.success(t("added"), {
        description: change.name,
        duration: TOAST_MS.action,
        action: { label: t("view"), onClick: () => router.push("/cart") },
      });
      return;
    }
    const undo = undoOf(change);
    toast.success(
      t(
        change.type === "remove"
          ? "removed"
          : change.type === "save"
            ? "saved"
            : "moved",
      ),
      undo && {
        duration: TOAST_MS.undo,
        className: "toast-undo",
        action: { label: t("undo"), onClick: () => mutate(undo) },
      },
    );
  }

  return {
    isPending,
    /** The offer being added (or moved back) that waits for the answer. A
     * remove never counts: its Add button comes back ready (owner, 2026-12-27). */
    pendingId: !isPending
      ? undefined
      : variables?.type === "add"
        ? variables.offerId
        : variables?.type === "move"
          ? variables.line.offerId
          : undefined,
    add: (offer: { id: string; price: number }, name: string) =>
      mutate({
        type: "add",
        offerId: offer.id,
        price: offer.price,
        qty: 1,
        name,
      }),
    setQty: (offerId: string, qty: number) =>
      mutate({ type: "qty", offerId, qty }),
    remove: (line: CartLine) => mutate({ type: "remove", line }),
    /** Favorites need an account, as the hearts do. */
    save: (line: CartLine) =>
      isMember()
        ? mutate({ type: "save", line })
        : router.push(withReturnTo("/login", "/cart")),
    move: (line: SavedLine) =>
      mutate({
        type: "move",
        line,
        qty: 1,
        joined: linesOf(client.getQueryData<Cart>(key)).some(
          (l) => l.offerId === line.offerId,
        ),
      }),
  };
}

/** The change that takes `change` back; none for what couldn't come back. */
function undoOf(change: Change): Change | undefined {
  if (change.type === "move") {
    // It joined a line that was there before: that one stays.
    if (change.joined) return undefined;
    const { line, qty } = change;
    return {
      type: "save",
      undo: true,
      line: {
        ...line,
        qty,
        max: qty,
        lowered: false,
        priceWas: null,
        warrantyMonths: 0,
      },
    };
  }
  if (change.type !== "remove" && change.type !== "save") return undefined;
  const { line } = change;
  if (line.stock === 0) return undefined;
  return change.type === "save"
    ? { type: "move", undo: true, line, qty: line.qty, joined: false }
    : {
        type: "add",
        undo: true,
        offerId: line.offerId,
        qty: line.qty,
        price: line.price,
        name: nameOf(line),
      };
}

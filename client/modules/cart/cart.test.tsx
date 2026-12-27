import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";

import { AddToCart } from "./components/add-to-cart";
import { guestItems, setGuestItems, withMore } from "./guest-cart";
import type { Cart, GuestItem } from "./types";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const OFFER = { id: "a".repeat(24), price: 2000 };
const STOCK = 3;

/** What the server makes of `items`. */
const cartOf = (items: { offerId: string; qty: number }[]): Cart => ({
  shipments: items.map(({ offerId, qty }) => ({
    store: { slug: "s", name: "S", isPlatform: false, logo: null },
    subtotal: qty * OFFER.price,
    shippingFee: 500,
    shipsInDays: 2,
    lines: [
      {
        offerId,
        product: { id: "p", slug: "phone", title: "Phone", image: null },
        variant: { id: "v", label: "Black", hex: null },
        price: OFFER.price,
        oldPrice: null,
        discountPct: 0,
        stock: STOCK,
        qty,
        max: STOCK,
        lowered: false,
        priceWas: null,
        warrantyMonths: 12,
      },
    ],
  })),
  totals: { itemCount: 1, items: 0, discount: 0, shipping: 0, total: 0 },
  freeShippingOver: 5000,
  saved: [],
});

/** What came back for `POST /cart/merge`, `null` to fail. */
let merged: Cart | null;
/** Set to keep the next answers waiting until it resolves. */
let held: Promise<void> | undefined;
const sent = vi.fn<(path: string, body: unknown) => void>();
beforeEach(() => {
  setGuestItems([]);
  merged = cartOf([]);
  held = undefined;
  sent.mockClear();
  vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
    const path = new URL(url, "http://x").pathname.split("/api/v1")[1]!;
    const body = init.body
      ? (JSON.parse(init.body as string) as { items: GuestItem[] })
      : undefined;
    sent(`${init.method ?? "GET"} ${path}`, body);
    if (path === "/cart/preview") {
      return (held ?? Promise.resolve()).then(() =>
        Response.json({ data: cartOf(body!.items) }),
      );
    }
    return Promise.resolve(
      merged
        ? Response.json({ data: merged })
        : Response.json(
            { error: { code: "INTERNAL", message: "" } },
            { status: 500 },
          ),
    );
  });
});
afterEach(() => {
  cleanup();
  document.cookie = "csrf_token=; max-age=0; path=/";
});

const client = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Button({ offer = OFFER }: { offer?: typeof OFFER }) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <AddToCart offer={offer} name="Phone · Black" />
    </NextIntlClientProvider>
  );
}

function renderButton() {
  render(
    <QueryClientProvider client={client()}>
      <Button />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

it("shows another variant's button at once, without a slide", () => {
  const queries = client();
  const { rerender } = render(
    <QueryClientProvider client={queries}>
      <Button />
    </QueryClientProvider>,
  );
  rerender(
    <QueryClientProvider client={queries}>
      <Button offer={{ id: "b".repeat(24), price: 2500 }} />
    </QueryClientProvider>,
  );
  // A slide would keep the old button on its way out beside the new one.
  expect(screen.getAllByRole("button", { name: "Add to cart" })).toHaveLength(
    1,
  );
});

it("slides to the stepper for a variant already in the cart", async () => {
  const other = { id: "b".repeat(24), price: 2500 };
  setGuestItems([{ offerId: other.id, qty: 1, price: other.price }]);
  const queries = client();
  const { rerender } = render(
    <QueryClientProvider client={queries}>
      <Button />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(sent).toHaveBeenCalled());
  rerender(
    <QueryClientProvider client={queries}>
      <Button offer={other} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Add one" });
  // The button is still sliding out.
  expect(
    screen.getByRole("button", { name: "Add to cart" }),
  ).toBeInTheDocument();
});

it("turns into a stepper that stops at the stock and goes back to the button", async () => {
  const user = renderButton();
  await user.click(screen.getByRole("button", { name: "Add to cart" }));
  const more = await screen.findByRole("button", { name: "Add one" });
  expect(more).toHaveFocus();
  expect(guestItems()).toEqual([{ offerId: OFFER.id, qty: 1, price: 2000 }]);

  await user.click(more);
  await user.click(more);
  await waitFor(() => expect(guestItems()[0]!.qty).toBe(3));
  expect(more).toHaveAttribute("aria-disabled", "true");
  await user.click(more);
  expect(guestItems()[0]!.qty).toBe(3);

  const less = screen.getByRole("button", { name: "Remove one" });
  await user.click(less);
  await user.click(less);
  await user.click(
    await screen.findByRole("button", { name: "Remove from cart" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Add to cart" })).toHaveFocus(),
  );
  expect(guestItems()).toEqual([]);
});

it("comes back from the stepper ready, with no spinner, while the removal waits", async () => {
  const other = { offerId: "b".repeat(24), qty: 1, price: 2500 };
  setGuestItems([{ offerId: OFFER.id, qty: 1, price: 2000 }, other]);
  const user = renderButton();
  const remove = await screen.findByRole("button", {
    name: "Remove from cart",
  });
  let release!: () => void;
  held = new Promise((resolve) => (release = resolve));
  await user.click(remove);
  // Only an add waits with a spinner (owner, 2026-12-27).
  expect(
    await screen.findByRole("button", { name: "Add to cart" }),
  ).not.toHaveAttribute("aria-busy");
  release();
  await waitFor(() => expect(guestItems()).toEqual([other]));
});

const MINE = [{ offerId: OFFER.id, qty: 2, price: 1500 }];

it("adds this device's cart to the account's, once, after signing in", async () => {
  setGuestItems(MINE);
  document.cookie = "csrf_token=t; path=/";
  merged = cartOf(MINE);
  renderButton();
  await screen.findByRole("button", { name: "Add one" });
  expect(sent.mock.calls).toEqual([["POST /cart/merge", { items: MINE }]]);
  expect(guestItems()).toEqual([]);
});

it("keeps this device's cart when joining it fails", async () => {
  setGuestItems(MINE);
  document.cookie = "csrf_token=t; path=/";
  merged = null;
  renderButton();
  await waitFor(() => expect(sent).toHaveBeenCalled());
  await waitFor(() => expect(guestItems()).toEqual(MINE));
});

it("sums the same offer up to 10 and ignores what isn't a cart", () => {
  const item = { offerId: OFFER.id, qty: 6, price: 1 };
  expect(withMore([item], { ...item, price: 2 })).toEqual([
    { ...item, qty: 10, price: 2 },
  ]);
  setGuestItems([item, { ...item, qty: 99 }, null as never]);
  expect(guestItems()).toEqual([item]);
});

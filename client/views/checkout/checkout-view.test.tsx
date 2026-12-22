import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { Address } from "~/modules/addresses/types";
import type { Cart, CartLine } from "~/modules/cart/types";

import { CheckoutView } from "./checkout-view";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/checkout",
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
}));
vi.mock("~/widgets/phone-bars/language-and-bell", () => ({
  LanguageAndBell: () => null,
}));

const place = {
  name: "Gulan Street, Erbil, Iraq",
  country: "IQ",
  city: "Erbil",
  line1: "Gulan Street",
  postalCode: "44001",
  location: { lat: 36.2, lng: 43.98 },
};
const HOME: Address = {
  id: "a1",
  label: "Home",
  recipientName: "Alex Morgan",
  phone: "+9647500000101",
  country: "IQ",
  city: "Erbil",
  line1: "60 Meter St",
  line2: "Apt 4",
  postalCode: null,
  location: { lat: 36.19, lng: 44 },
  isDefault: true,
};

const lineOf = (name: string, more: Partial<CartLine> = {}): CartLine => ({
  offerId: name,
  product: { id: name, slug: name, title: name, image: null },
  variant: { id: name, label: "", hex: null },
  price: 9900,
  oldPrice: null,
  discountPct: 0,
  stock: 5,
  qty: 1,
  max: 5,
  lowered: false,
  priceWas: null,
  warrantyMonths: 0,
  ...more,
});
const SHIPMENT = {
  store: { slug: "techhub", name: "TechHub", isPlatform: false, logo: null },
  subtotal: 0,
  shippingFee: 499,
  shipsInDays: 2,
};

let addresses: Address[];
let itemCount: number;
let lines: CartLine[];
let sent: { method: string; url: string; body: unknown }[];
let balance: number;
let headers: Headers[];
/** What `POST /checkout` answers, one after the other. */
let answers: { status?: number; body: unknown }[];

beforeEach(() => {
  router.replace.mockClear();
  addresses = [];
  itemCount = 1;
  lines = [];
  sent = [];
  balance = 0;
  headers = [];
  answers = [];
  router.push.mockClear();
  sessionStorage.clear();
  document.cookie = "csrf_token=t; path=/";
  document.cookie = "deliver_address=; path=/; max-age=0";
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    const reply = (data: unknown) => Promise.resolve(Response.json({ data }));
    if (init.method !== "GET") {
      const body = JSON.parse(init.body as string) as Omit<Address, "id">;
      if (url.endsWith("/cart/discount")) {
        const { code } = body as unknown as { code: string };
        if (code === "NOPE") {
          const error = {
            code: "CODE_MIN_SUBTOTAL",
            details: { missing: 500 },
          };
          return Promise.resolve(Response.json({ error }, { status: 409 }));
        }
        return reply({
          code,
          amount: 6000,
          type: "percent",
          value: 10,
          maxDiscount: 6000,
          itemCount: 1,
          storeName: "TechHub",
        });
      }
      sent.push({ method: init.method!, url, body });
      if (url.endsWith("/checkout")) {
        headers.push(new Headers(init.headers));
        const { status = 201, body } = answers.shift()!;
        return Promise.resolve(Response.json(body, { status }));
      }
      const saved = { ...HOME, ...body, id: "a2" };
      addresses = [...addresses, saved];
      return reply(saved);
    }
    if (url.endsWith("/me")) return reply({ user: { name: "Alex Morgan" } });
    if (url.endsWith("/wallet")) return reply({ balance });
    if (url.endsWith("/addresses")) return reply(addresses);
    if (url.endsWith("/geo/countries"))
      return reply([{ code: "IQ", name: "Iraq" }]);
    if (url.includes("/geo/search")) return reply([place]);
    const cart: Cart = {
      shipments: lines.length > 0 ? [{ ...SHIPMENT, lines }] : [],
      totals: { itemCount, items: 0, discount: 0, shipping: 0, total: 25_900 },
      freeShippingOver: null,
      saved: [],
    };
    return reply(cart);
  });
});

function load(searchParams = "") {
  render(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <QueryClientProvider client={makeQueryClient()}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <CheckoutView />
        </NextIntlClientProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  return userEvent.setup();
}

it("adds the first address from the map, chooses it and continues", async () => {
  const user = load();
  // Nobody has to ask for the form when there is no address.
  const search = await screen.findByLabelText("Search a street or place");
  await user.click(screen.getByRole("button", { name: "Save address" }));
  expect(await screen.findByText("Place the pin on the map")).toBeVisible();
  expect(sent).toHaveLength(0);

  // Enter searches, and doesn't send the form.
  await user.type(search, "gulan{Enter}");
  await user.click(await screen.findByRole("button", { name: place.name }));
  expect(screen.getByLabelText("City")).toHaveValue("Erbil");
  expect(screen.getByLabelText("Street address")).toHaveValue("Gulan Street");

  await user.type(screen.getByLabelText("Phone number"), "00964 750-000-0101");
  await user.click(screen.getByRole("button", { name: "Save address" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(sent).toEqual([
    {
      method: "POST",
      url: "/api/v1/addresses",
      body: {
        label: "Home",
        recipientName: "Alex Morgan",
        phone: "+9647500000101",
        country: "IQ",
        city: "Erbil",
        line1: "Gulan Street",
        postalCode: "44001",
        location: place.location,
        isDefault: true,
      },
    },
  ]);

  expect(await screen.findByRole("radio")).toBeChecked();
  await user.click(
    screen.getByRole("button", { name: "Continue to shipping" }),
  );
  expect(
    await screen.findByRole("heading", { name: "Deliver to Home" }),
  ).toBeVisible();
});

it("edits an address, keeping its own name", async () => {
  addresses = [{ ...HOME, label: "Parents" }];
  const user = load();
  await user.click(await screen.findByRole("button", { name: "Edit Parents" }));
  expect(screen.getByLabelText("Give it a name, like Parents")).toHaveValue(
    "Parents",
  );
  await user.clear(screen.getByLabelText("City"));
  await user.click(screen.getByRole("button", { name: "Save address" }));
  expect(await screen.findByText("Enter a city")).toBeVisible();
  await user.type(screen.getByLabelText("City"), "Duhok");
  await user.click(screen.getByRole("button", { name: "Save address" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatchObject({
    method: "PATCH",
    url: "/api/v1/addresses/a1",
    body: { label: "Parents", city: "Duhok", line2: "Apt 4" },
  });
});

it("sends an empty cart back to the cart", async () => {
  itemCount = 0;
  load();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/cart"));
});

it("shows the shipments and asks about what changed before payment", async () => {
  addresses = [HOME];
  lines = [
    lineOf("Speaker"),
    lineOf("Headphones", { qty: 2 }),
    lineOf("Lamp"),
    lineOf("Camera", { stock: 0 }),
  ];
  const user = load();
  const forward = (name: string) =>
    user.click(screen.getByRole("button", { name }));
  await screen.findByRole("radio");
  await forward("Continue to shipping");

  expect(await screen.findByText("Shipment 1 of 1")).toBeVisible();
  expect(screen.getByLabelText("Headphones, quantity 2")).toBeVisible();
  expect(screen.queryByLabelText(/^Camera/)).toBeNull();
  expect(screen.getByRole("note")).toHaveTextContent(
    "Camera is unavailable, so it isn't in this order.",
  );

  lines = [
    lineOf("Speaker", { price: 10_900, priceWas: 9900 }),
    lineOf("Headphones", { qty: 1, stock: 1, max: 1, lowered: true }),
    lineOf("Lamp", { stock: 0 }),
  ];
  await forward("Continue to payment");
  const dialog = within(await screen.findByRole("dialog"));
  const rows = dialog.getAllByRole("listitem");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent(/Price went up from .*\$99.* to .*\$109/);
  expect(rows[1]).toHaveTextContent(/Quantity changed from .*2.* to .*1/);
  expect(rows[2]).toHaveTextContent("No longer available");

  // Seen once, it isn't asked again.
  await user.click(dialog.getByRole("button", { name: "Continue" }));
  expect(
    await screen.findByText("Payment", { selector: "[aria-current] *" }),
  ).toBeVisible();
});

it("goes straight to payment when nothing changed", async () => {
  addresses = [HOME];
  lines = [lineOf("Speaker")];
  const user = load();
  await screen.findByRole("radio");
  await user.click(
    screen.getByRole("button", { name: "Continue to shipping" }),
  );
  await user.click(screen.getByRole("button", { name: "Continue to payment" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Continue to payment" }),
    ).toBeNull(),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

const order = (status: string) => ({
  id: "o1",
  number: "VD-26-000001",
  status,
  total: 25_900,
  expiresAt: "2026-12-22T00:00:00Z",
});

it("pays from the wallet with a code", async () => {
  addresses = [HOME];
  lines = [lineOf("Speaker", { price: 25_400 })];
  balance = 20_000;
  answers = [{ body: { data: { order: order("paid") } } }];
  const user = load("?step=payment");

  // $200.00 isn't enough for $259.00, until the code takes $60.00 off.
  expect(await screen.findByRole("radio", { name: /wallet/ })).toBeDisabled();
  expect(screen.getByRole("radio", { name: /Bank card/ })).toBeChecked();
  expect(screen.getByRole("link", { name: "Top up wallet" })).toBeVisible();

  const field = screen.getByRole("textbox", { name: "Discount code" });
  const apply = screen.getByRole("button", { name: "Apply" });
  await user.click(apply);
  expect(await screen.findByText("Enter a code")).toBeVisible();
  await user.type(field, "nope");
  await user.click(apply);
  expect(
    await screen.findByText("Add $5.00 more to use this code"),
  ).toBeVisible();
  await user.clear(field);
  await user.type(field, "winter10{Enter}");
  expect(
    await screen.findByText("10% off 1 item sold by TechHub · up to $60.00"),
  ).toBeVisible();

  expect(screen.getByRole("radio", { name: /wallet/ })).toBeChecked();
  await user.click(await screen.findByRole("button", { name: /from wallet$/ }));
  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith("/checkout/result?order=o1"),
  );
  expect(sent.at(-1)!.body).toEqual({
    addressId: "a1",
    paymentMethod: "wallet",
    items: [{ offerId: "Speaker", qty: 1, price: 25_400 }],
    total: 19_900,
    discountCode: "WINTER10",
  });
});

it("shows what changed when the order is refused, then sends the card to its page", async () => {
  addresses = [HOME];
  lines = [lineOf("Speaker")];
  const changed: Cart = {
    shipments: [{ ...SHIPMENT, lines: [lineOf("Speaker", { price: 10_900 })] }],
    totals: { itemCount: 1, items: 0, discount: 0, shipping: 0, total: 26_900 },
    freeShippingOver: null,
    saved: [],
  };
  const waiting = {
    body: {
      data: {
        order: order("pending_payment"),
        paymentUrl: "https://pay.example/1",
      },
    },
  };
  answers = [
    {
      status: 409,
      body: { error: { code: "CART_CHANGED", details: { cart: changed } } },
    },
    { status: 502, body: { error: { code: "PAYMENT_PROVIDER_ERROR" } } },
    waiting,
  ];
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  const user = load("?step=payment");
  await screen.findByRole("radio", { name: /Bank card/ });
  const [pay] = await screen.findAllByRole("button", { name: /^Pay/ });
  await waitFor(() => expect(pay).not.toHaveAttribute("aria-disabled", "true"));
  await user.click(pay!);

  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByRole("listitem")).toHaveTextContent(/Price went up/);
  await user.click(dialog.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await user.click(pay!);
  await waitFor(() => expect(sent).toHaveLength(2));
  await waitFor(() => expect(pay).not.toHaveAttribute("aria-busy", "true"));
  await user.click(pay!);
  await waitFor(() =>
    expect(assign).toHaveBeenCalledWith("https://pay.example/1"),
  );
  expect(sent.at(-1)!.body).toMatchObject({
    paymentMethod: "gateway",
    items: [{ price: 10_900 }],
    total: 26_900,
  });
  // The same order again, so the same key; another one after the change.
  const keys = headers.map((h) => h.get("Idempotency-Key"));
  expect(keys[1]).toBe(keys[2]);
  expect(keys[0]).not.toBe(keys[1]);
  vi.unstubAllGlobals();
});

it("goes to the result when the card was paid meanwhile, without a new order", async () => {
  addresses = [HOME];
  lines = [lineOf("Speaker")];
  answers = [{ status: 201, body: { data: { order: order("paid") } } }];
  const user = load("?step=payment");
  await screen.findByRole("radio", { name: /Bank card/ });
  const [pay] = await screen.findAllByRole("button", { name: /^Pay/ });
  await waitFor(() => expect(pay).not.toHaveAttribute("aria-disabled", "true"));
  await user.click(pay!);
  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/checkout\/result\?order=/),
    ),
  );
  expect(sent.filter((s) => s.url.endsWith("/checkout"))).toHaveLength(1);
});

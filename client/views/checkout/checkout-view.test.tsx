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
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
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

beforeEach(() => {
  router.replace.mockClear();
  addresses = [];
  itemCount = 1;
  lines = [];
  sent = [];
  document.cookie = "csrf_token=t; path=/";
  document.cookie = "deliver_address=; path=/; max-age=0";
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    const reply = (data: unknown) => Promise.resolve(Response.json({ data }));
    if (init.method !== "GET") {
      const body = JSON.parse(init.body as string) as Omit<Address, "id">;
      sent.push({ method: init.method!, url, body });
      const saved = { ...HOME, ...body, id: "a2" };
      addresses = [...addresses, saved];
      return reply(saved);
    }
    if (url.endsWith("/me")) return reply({ user: { name: "Alex Morgan" } });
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

function load() {
  render(
    <NuqsTestingAdapter hasMemory>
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
  expect(await screen.findByText("Deliver to Home")).toBeVisible();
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

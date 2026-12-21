import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { Address } from "~/modules/addresses/types";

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

let addresses: Address[];
let itemCount: number;
let sent: { method: string; url: string; body: unknown }[];

beforeEach(() => {
  router.replace.mockClear();
  addresses = [];
  itemCount = 1;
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
    return reply({
      shipments: [],
      totals: { itemCount, items: 0, discount: 0, shipping: 0, total: 0 },
      freeShippingOver: null,
      saved: [],
    });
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

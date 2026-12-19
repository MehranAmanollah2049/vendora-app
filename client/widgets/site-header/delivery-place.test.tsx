import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { matchCities } from "~/modules/addresses/match-cities";
import type { Address, City } from "~/modules/addresses/types";

import { DeliveryPlace } from "./delivery-place";

vi.mock("~/i18n/navigation", () => ({
  usePathname: () => "/deals",
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
}));

const CITIES: City[] = [
  ["erbil", "Erbil", "Iraq"],
  ["sulaymaniyah", "Sulaymaniyah", "Iraq"],
  ["duhok", "Duhok", "Iraq"],
  ["baghdad", "Baghdad", "Iraq"],
  ["tehran", "Tehran", "Iran"],
  ["dubai", "Dubai", "United Arab Emirates"],
  ["berlin", "Berlin", "Germany"],
].map(([id, name, country]) => ({ id: id!, name: name!, country: country! }));

const address = (id: string, fields: Partial<Address>): Address => ({
  id,
  label: "Home",
  recipientName: "Alex Morgan",
  phone: "+9647500000101",
  country: "IQ",
  city: "Erbil",
  line1: "60 Meter St",
  line2: null,
  postalCode: null,
  location: { lat: 36, lng: 44 },
  isDefault: false,
  ...fields,
});

let addresses: Address[];
const asked: string[] = [];
beforeEach(() => {
  asked.length = 0;
  addresses = [
    address("a1", { isDefault: true, line2: "Apt 4" }),
    address("a2", { label: "Parents", city: "Duhok" }),
  ];
  for (const name of ["csrf_token", "deliver_city", "deliver_address"]) {
    document.cookie = `${name}=; path=/; max-age=0`;
  }
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(url);
    if (url.endsWith("/me")) return new Promise(() => undefined);
    const data = url.endsWith("/geo/cities") ? CITIES : addresses;
    return Promise.resolve(Response.json({ data }));
  });
});

/** A fresh page load: nothing is left but the cookies. */
function load() {
  cleanup();
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <DeliveryPlace as="icon" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const button = (name: string) => screen.findByRole("button", { name });
const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

describe("a guest", () => {
  it("searches for a city, and keeps it after a reload", async () => {
    const user = load();
    await user.click(await button("Choose address"));
    expect(await screen.findAllByRole("radio")).toHaveLength(6);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Sign in to use your saved addresses" }),
    ).toHaveAttribute("href", "/login?returnTo=%2Fdeals");

    await user.type(screen.getByRole("searchbox"), "berl");
    await user.click(await screen.findByText("Berlin"));
    await closed();
    await button("Deliver to Berlin");

    const again = load();
    await again.click(await button("Deliver to Berlin"));
    // Not one of the first 6, but the chosen one is always in sight.
    expect(await screen.findByRole("radio", { name: /Berlin/ })).toBeChecked();
    expect(asked.some((url) => url.endsWith("/addresses"))).toBe(false);
  });

  it("says when no city matches", async () => {
    const user = load();
    await user.click(await button("Choose address"));
    await user.type(await screen.findByRole("searchbox"), "xqzv");
    expect(await screen.findByText("No city found")).toBeInTheDocument();
  });

  it("chooses again when the remembered city is gone", async () => {
    document.cookie = "deliver_city=atlantis; path=/";
    load();
    await button("Choose address");
  });
});

describe("a signed-in person", () => {
  beforeEach(() => {
    document.cookie = "csrf_token=t; path=/";
  });

  it("starts at the default, and keeps another pick after a reload", async () => {
    const user = load();
    await user.click(await button("Deliver to Erbil"));
    expect(await screen.findByRole("radio", { name: /Home/ })).toBeChecked();
    expect(screen.getByText("60 Meter St, Apt 4 · Erbil")).toBeInTheDocument();

    await user.click(screen.getByText("Parents"));
    await closed();
    load();
    await button("Deliver to Duhok");
    expect(asked.some((url) => url.endsWith("/geo/cities"))).toBe(false);
  });

  it("stays open under the arrow keys and closes on Enter", async () => {
    const user = load();
    await user.click(await button("Deliver to Erbil"));
    (await screen.findByRole("radio", { name: /Home/ })).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: /Parents/ })).toBeChecked();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    await closed();
    await button("Deliver to Duhok");
  });

  it("falls back to the default when the pick was deleted", async () => {
    document.cookie = "deliver_address=gone; path=/";
    load();
    await button("Deliver to Erbil");
  });

  it("shows skeletons while loading, then a refusal at once", async () => {
    let answer = (_: Response) => {};
    const fetchMock = vi.fn((url: string) =>
      url.endsWith("/addresses")
        ? new Promise<Response>((resolve) => (answer = resolve))
        : new Promise<Response>(() => undefined),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = load();
    await user.click(await button("Deliver to"));
    await screen.findByRole("dialog");
    expect(document.querySelectorAll("[data-slot=skeleton]")).toHaveLength(3);
    expect(screen.queryByText(/follow this address/)).toBeNull();

    answer(Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 }));
    expect(
      await screen.findByText("Couldn't load this list"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/follow this address/)).toBeNull();
    const calls = fetchMock.mock.calls.filter(([u]) =>
      u.endsWith("/addresses"),
    );
    expect(calls).toHaveLength(1);
  });

  it("offers to add a first address", async () => {
    addresses = [];
    const user = load();
    await user.click(await button("Choose address"));
    expect(
      await screen.findByText("No saved addresses yet"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Add a new address" }),
    ).toHaveAttribute("href", "/account/addresses");
  });
});

it("matches cities in any script, by city or country", () => {
  const cities = [
    { id: "sulaymaniyah", name: "سلیمانیه", country: "عراق" },
    { id: "kirkuk", name: "کرکوک", country: "عراق" },
  ];
  const ids = (q: string) => matchCities(cities, q).map((c) => c.id);
  // Typed on an Arabic keyboard.
  expect(ids("سليمانية")).toEqual(["sulaymaniyah"]);
  expect(ids("KIRK")).toEqual(["kirkuk"]);
  expect(ids("عراق")).toHaveLength(2);
});

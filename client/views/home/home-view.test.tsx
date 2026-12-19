import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { homeKeys } from "~/modules/home/keys";
import type { Deal, Home } from "~/modules/home/types";

import { HomeView } from "./home-view";

vi.mock("~/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/widgets/phone-bars/home-top-bar", () => ({
  HomeTopBar: () => null,
}));
vi.mock("~/widgets/site-footer/site-footer", () => ({
  PhoneFooter: () => null,
}));
vi.mock("~/modules/auth/components/by-viewer", () => ({
  ByViewer: ({ guest }: { guest: React.ReactNode }) => guest,
}));
// jsdom can't tell what is in view, which starts the counting numbers.
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));
// Embla measures the slides, which jsdom can't.
vi.mock("embla-carousel-react", () => ({
  default: () => [() => undefined, undefined],
}));

const NOW = Date.parse("2026-12-19T12:00:00Z");
const deal = (id: string, seconds: number, extra?: Partial<Deal>): Deal => ({
  id,
  slug: id,
  title: `Deal ${id}`,
  image: null,
  brand: { slug: "apple", name: "Apple" },
  rating: { avg: 4.6, count: 12 },
  colors: { options: [{ label: "Black", hex: "#000000" }], more: 2 },
  price: 7500,
  oldPrice: 10000,
  discountPct: 25,
  stock: 20,
  soldPct: 0,
  saleEndsAt: new Date(NOW + seconds * 1000).toISOString(),
  ...extra,
});
const HOME: Home = {
  banners: [{ id: "b", title: "New phone", image: "/x.webp", link: "/p/1/x" }],
  categories: [
    { slug: "phones", name: "Phones", image: "/x.webp", productCount: 62 },
  ],
  departments: [
    {
      slug: "beauty",
      name: "Beauty",
      tiles: ["skin", "hair", "nails", "beauty"].map((slug) => ({
        slug,
        name: slug,
        image: "/x.webp",
      })),
    },
  ],
  deals: [],
  freeShippingOver: 5000,
};

function show(home?: Home) {
  const client = makeQueryClient();
  if (home) client.setQueryData(homeKeys.page("en"), home, { updatedAt: NOW });
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <HomeView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

it("counts down to the first deal to end, then shows the next one", async () => {
  show({
    ...HOME,
    deals: [
      deal("a", 2),
      deal("b", 90_061),
      ...["c", "d", "e"].map((id) => deal(id, 200_000)),
    ],
  });
  const band = within(screen.getByRole("region", { name: "Flash deals" }));
  expect(band.getByRole("timer")).toHaveAccessibleName(
    "Ends in 0 days 0 hours 0 minutes 2 seconds",
  );
  expect(band.getByRole("link", { name: "Deal a" })).toHaveAttribute(
    "href",
    "/p/a/a",
  );
  expect(band.queryByRole("link", { name: "Deal e" })).toBeNull();

  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(band.getByRole("timer")).toHaveAccessibleName(
    "Ends in 1 days 1 hours 0 minutes 59 seconds",
  );
  expect(band.getByRole("link", { name: "Deal e" })).toBeInTheDocument();
  await waitFor(() =>
    expect(band.queryByRole("link", { name: "Deal a" })).toBeNull(),
  );
});

it("drops the band without deals", () => {
  show({ ...HOME, deals: [deal("a", -5)] });
  expect(screen.queryByRole("region", { name: "Flash deals" })).toBeNull();
  expect(
    screen.getByRole("region", { name: "Shop by department" }),
  ).toBeInTheDocument();
});

it("shows a card's price, stock, colors and rating", () => {
  show({
    ...HOME,
    deals: [
      deal("a", 900, { stock: 3, soldPct: 64 }),
      deal("b", 900, { rating: { avg: 0, count: 0 }, oldPrice: null }),
      deal("c", 900, { stock: 0 }),
    ],
  });
  const [a, b, c] = screen.getAllByRole("article");
  expect(a).toHaveTextContent("Only 3 left");
  expect(a).toHaveTextContent("Rated 4.6 out of 5 by 12");
  expect(within(a!).getByRole("img")).toHaveAccessibleName("3 colors in stock");
  expect(a!.querySelector("s")).toHaveTextContent("10000");
  expect(a).toHaveTextContent("0.64 sold");
  expect(b).toHaveTextContent("0 sold");
  expect(b).toHaveTextContent("New");
  expect(b).toHaveTextContent("20 in stock");
  expect(b!.querySelector("s")).toBeNull();
  expect(c).toHaveTextContent("Out of stock");
  expect(c).not.toHaveTextContent("7500");
});

it("opens the product list from See all", () => {
  show(HOME);
  for (const name of ["Shop by category", "Shop by department"]) {
    const section = within(screen.getByRole("region", { name }));
    expect(section.getByRole("link", { name: /^See all/ })).toHaveAttribute(
      "href",
      "/products",
    );
  }
});

it("names the tile that stands for the whole department", () => {
  show(HOME);
  expect(screen.getByRole("link", { name: "All Beauty" })).toHaveAttribute(
    "href",
    "/categories/beauty",
  );
});

it("promises free shipping only when there is some", () => {
  show({ ...HOME, freeShippingOver: null });
  expect(screen.getByText("Tracked shipping")).toBeInTheDocument();
  expect(screen.queryByText(/Free shipping/)).toBeNull();
});

it("asks the API itself when the server page had no data", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 }),
    )
    .mockResolvedValueOnce(Response.json({ data: HOME }));
  vi.stubGlobal("fetch", fetch);
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.click();
  expect(await screen.findByText(/Free shipping over/)).toBeInTheDocument();
});

import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { homeKeys } from "~/modules/home/keys";
import type { Deal, Home } from "~/modules/home/types";

import { HomeView } from "./home-view";

vi.mock("~/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ push: vi.fn<() => void>() }),
  usePathname: () => "/",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/widgets/stories/stories-row", () => ({ StoriesRow: () => null }));
vi.mock("~/widgets/phone-bars/home-top-bar", () => ({
  HomeTopBar: () => null,
}));
vi.mock("~/widgets/site-footer/site-footer", () => ({
  PhoneFooter: () => null,
}));
vi.mock("~/modules/auth/components/by-viewer", () => ({
  ByViewer: ({ guest }: { guest: React.ReactNode }) => guest,
}));
// The numbers count up when the page opens; here they are just there.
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
  dealsEndAt: null,
  brands: [],
  bestSellers: [],
  stores: [],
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

  // It stays a moment: a fresh answer could have its next sale.
  await act(() => vi.advanceTimersByTimeAsync(11_000));
  expect(band.getByRole("timer")).toHaveAccessibleName(
    "Ends in 1 days 1 hours 0 minutes 50 seconds",
  );
  expect(band.getByRole("link", { name: "Deal e" })).toBeInTheDocument();
  await waitFor(() =>
    expect(band.queryByRole("link", { name: "Deal a" })).toBeNull(),
  );
});

it("counts to the end of a deal that isn't shown, then asks again", async () => {
  const endsIn = (s: number) => new Date(NOW + s * 1000).toISOString();
  const home = { ...HOME, deals: [deal("a", 9000)] };
  const fetch = vi.fn(() =>
    Promise.resolve(
      Response.json({ data: { ...home, dealsEndAt: endsIn(600) } }),
    ),
  );
  vi.stubGlobal("fetch", fetch);
  show({ ...home, dealsEndAt: endsIn(3) });
  const timer = screen.getByRole("timer");
  expect(timer).toHaveAccessibleName(/ 0 minutes [23] seconds$/);
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(fetch.mock.calls).toContainEqual([
    expect.stringContaining("/home"),
    expect.anything(),
  ]);
  await waitFor(() => expect(timer).toHaveAccessibleName(/ 9 minutes /));
  expect(screen.getByRole("link", { name: "Deal a" })).toBeInTheDocument();
});

it("still opens with a cached answer from before the rows existed", () => {
  const { brands, bestSellers, stores, ...old } = HOME;
  expect([brands, bestSellers, stores]).toEqual([[], [], []]);
  show(old as Home);
  expect(
    screen.getByRole("region", { name: "Shop by department" }),
  ).toBeInTheDocument();
});

it("drops the band without deals", () => {
  show({ ...HOME, deals: [deal("a", -15)] });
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

const product = (id: string) => deal(id, 0, { title: `Product ${id}` });
const five = (prefix: string) =>
  [1, 2, 3, 4, 5].map((n) => product(`${prefix}${n}`));

it("switches the best sellers to one category, See all included", async () => {
  show({
    ...HOME,
    bestSellers: [
      { category: null, products: five("all") },
      {
        category: { slug: "fashion", name: "Fashion" },
        products: five("fashion"),
      },
    ],
  });
  const row = within(screen.getByRole("region", { name: "Best sellers" }));
  const seeAll = row.getByRole("link", { name: /^See all/ });
  expect(seeAll).toHaveAttribute("href", "/products?sort=best-selling");
  expect(row.getByRole("button", { name: "All" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  act(() => row.getByRole("button", { name: "Fashion" }).click());
  expect(row.getByRole("link", { name: "Product fashion1" })).toBeVisible();
  expect(seeAll).toHaveAttribute(
    "href",
    "/categories/fashion?sort=best-selling",
  );
  await waitFor(() =>
    expect(row.queryByRole("link", { name: "Product all1" })).toBeNull(),
  );
});

it("shows what a signed-in person viewed, and nothing to guests", async () => {
  const fetch = vi.fn((url: string) =>
    Promise.resolve(
      url.endsWith("/visits")
        ? Response.json({ data: [product("seen")] })
        : url.endsWith("/me")
          ? Response.json({ data: { user: { id: "u", name: "Sam" } } })
          : Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 }),
    ),
  );
  vi.stubGlobal("fetch", fetch);
  show(HOME);
  expect(fetch).not.toHaveBeenCalledWith(
    expect.stringContaining("/visits"),
    expect.anything(),
  );
  expect(screen.queryByRole("region", { name: "Recently viewed" })).toBeNull();
  cleanup();

  document.cookie = "csrf_token=token";
  show(HOME);
  const row = within(
    await screen.findByRole("region", { name: "Recently viewed" }),
  );
  expect(row.getByRole("link", { name: "Product seen" })).toBeInTheDocument();
  document.cookie = "csrf_token=; max-age=0";
});

it("shows a store's numbers, or that nobody rated it yet", () => {
  const store = {
    slug: "techhub",
    name: "TechHub",
    isPlatform: false,
    logo: null,
    description: "Phones and laptops.",
    city: "Dubai",
    country: "United Arab Emirates",
    rating: { avg: 4.7, count: 3860 },
    salesCount: 21300,
    productCount: 412,
    likes: 7,
  };
  show({
    ...HOME,
    stores: [
      store,
      {
        ...store,
        slug: "vendora",
        name: "Vendora",
        isPlatform: true,
        rating: { avg: 0, count: 0 },
      },
    ],
  });
  const [seller, vendora] = within(
    screen.getByRole("region", { name: "Popular stores" }),
  ).getAllByRole("article");
  expect(seller).toHaveTextContent("Dubai, United Arab Emirates");
  expect(seller).toHaveTextContent("3860 ratings");
  expect(seller).not.toHaveTextContent("Official");
  expect(
    within(seller!).getByRole("link", { name: /^View profile/ }),
  ).toHaveAttribute("href", "/stores/techhub");
  expect(vendora).toHaveTextContent("Official");
  expect(vendora).toHaveTextContent("No ratings");
});

it("opens the categories and the product list from See all", () => {
  show(HOME);
  for (const [name, href] of [
    ["Shop by category", "/categories"],
    ["Shop by department", "/products"],
  ] as const) {
    const section = within(screen.getByRole("region", { name }));
    expect(section.getByRole("link", { name: /^See all/ })).toHaveAttribute(
      "href",
      href,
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

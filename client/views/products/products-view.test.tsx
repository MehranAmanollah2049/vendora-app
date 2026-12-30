import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import type { BrandDetail } from "~/modules/brands/types";
import type { Facets } from "~/modules/products/types";
import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";

import { ProductsView } from "./products-view";

let pathname: string;
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => pathname,
  getPathname: ({ href }: { href: string }) => href,
}));
vi.mock("~/widgets/search/search-box", () => ({ SearchBox: () => null }));
vi.mock("next/image", () => ({ default: () => null }));
// The numbers count up when the page opens; here they are just there.
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const card = (id: string) => ({
  id,
  slug: id,
  title: `Product ${id}`,
  image: null,
  brand: null,
  rating: { avg: 0, count: 0 },
  colors: { options: [], more: 0 },
  price: 1000,
  oldPrice: null,
  discountPct: 0,
  stock: 5,
});
const FACETS: Facets = {
  category: {
    path: [{ slug: "men", name: "Men's", count: 9 }],
    options: [
      {
        slug: "shirts",
        name: "Shirts",
        icon: null,
        count: 5,
        hasChildren: false,
      },
      {
        slug: "shoes",
        name: "Shoes",
        icon: null,
        count: 4,
        hasChildren: false,
      },
    ],
  },
  brands: [
    { slug: "nike", name: "Nike", count: 3 },
    { slug: "puma", name: "Puma", count: 0 },
  ],
  price: { min: 1050, max: 99_999 },
  attributes: [
    {
      key: "size",
      name: "Size",
      type: "select",
      options: [
        { value: "m", label: "M", hex: null, count: 2 },
        { value: "3xl", label: "3XL", hex: null, count: 0 },
      ],
    },
  ],
  rating: { 4: 1, 3: 2 },
  discount: { 1: 2, 10: 1, 25: 0, 50: 0 },
  sellers: [{ slug: "vendora", name: "Vendora", isPlatform: true, count: 4 }],
  inStock: 5,
  shipsWithin: 2,
  warranty: 0,
};
const page = (ids: string[], nextCursor: string | null, total: number) =>
  Response.json({
    data: ids.map(card),
    meta: { nextCursor, total, facets: FACETS },
  });

/** The sentinel under the grid comes into view. */
let reachEnd: () => void;
const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

beforeEach(() => {
  onUrlUpdate.mockClear();
  pathname = "/products";
  reachEnd = () => undefined;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        reachEnd = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {
        reachEnd = () => undefined;
      }
    },
  );
});

function show(
  search: string,
  answer: (query: URLSearchParams) => Response | Promise<Response>,
  brand?: BrandDetail,
  deals?: boolean,
) {
  const fetch = vi.fn((url: string) =>
    Promise.resolve(answer(new URL(url, "http://x").searchParams)),
  );
  vi.stubGlobal("fetch", fetch);
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  render(
    <NuqsTestingAdapter
      searchParams={search}
      onUrlUpdate={onUrlUpdate}
      hasMemory
    >
      <NextIntlClientProvider locale="en" messages={messages}>
        <QueryClientProvider client={client}>
          <ProductsView brand={brand} deals={deals} />
        </QueryClientProvider>
      </NextIntlClientProvider>
    </NuqsTestingAdapter>,
  );
  return fetch;
}
const titles = () =>
  screen.getAllByRole("article").map((c) => c.querySelector("h3")!.textContent);
const pills = () => within(screen.getAllByRole("radiogroup")[0]!);

it("loads the next page near the end, once, and says when it's over", async () => {
  const fetch = show("", (query) =>
    query.get("cursor") === "next"
      ? // "b" moved to the second page meanwhile.
        page(["b", "c"], null, 3)
      : page(["a", "b"], "next", 3),
  );
  await screen.findByText("Product a");
  expect(screen.queryByText(/You've seen all/)).toBeNull();
  act(() => {
    reachEnd();
    reachEnd();
  });
  await screen.findByText("Product c");
  expect(titles()).toEqual(["Product a", "Product b", "Product c"]);
  expect(await screen.findByText(/You've seen all/)).toHaveTextContent(
    "You've seen all 3 products",
  );
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("keeps the old results until the new sort is there, and sets the URL", async () => {
  let answer!: (response: Response) => void;
  show("", (query) =>
    query.get("sort") === "newest"
      ? new Promise((resolve) => (answer = resolve))
      : page(["a"], "next", 30),
  );
  await screen.findByText("Product a");
  act(() => pills().getByRole("radio", { name: "Newest" }).click());
  await waitFor(() =>
    expect(onUrlUpdate.mock.lastCall![0].queryString).toBe("?sort=newest"),
  );
  expect(titles()).toEqual(["Product a"]);
  expect(screen.queryByText(/You've seen all/)).toBeNull();

  await act(async () => answer(page(["z"], null, 1)));
  await waitFor(() => expect(titles()).toEqual(["Product z"]));

  // The default sort leaves the URL clean.
  act(() => pills().getByRole("radio", { name: "Best selling" }).click());
  await waitFor(() =>
    expect(onUrlUpdate.mock.lastCall![0].queryString).toBe(""),
  );
});

it("draws every card of a long new list", async () => {
  const many = Array.from({ length: 12 }, (_, i) => `n${i}`);
  show("", (query) =>
    query.get("sort") === "newest"
      ? page(many, null, 12)
      : page(["a"], null, 1),
  );
  await screen.findByText("Product a");
  act(() => pills().getByRole("radio", { name: "Newest" }).click());
  await waitFor(() =>
    expect(titles()).toEqual(many.map((id) => `Product ${id}`)),
  );
});

it("searches by relevance, and says when nothing matches", async () => {
  const fetch = show("?q=%20sony%20&sort=nonsense", () => page([], null, 0));
  expect(await screen.findByText("No products match “sony”")).toBeVisible();
  expect(fetch.mock.calls[0]![0]).toContain("/products?sort=relevance&q=sony");
  expect(pills().getByRole("radio", { name: "Most relevant" })).toBeChecked();
  expect(screen.getByRole("link", { name: "All products" })).toHaveAttribute(
    "href",
    "/products",
  );
});

it("offers relevance only to a search", async () => {
  show("?sort=relevance", () => page(["a"], null, 1));
  await screen.findByText("Product a");
  expect(pills().queryByRole("radio", { name: "Most relevant" })).toBeNull();
  expect(pills().getByRole("radio", { name: "Best selling" })).toBeChecked();
});

it("retries a page that failed without losing the list", async () => {
  let down = true;
  show("", (query) =>
    !query.get("cursor")
      ? page(["a"], "next", 2)
      : down
        ? Response.json({ error: { code: "INTERNAL_ERROR" } }, { status: 500 })
        : page(["b"], null, 2),
  );
  await screen.findByText("Product a");
  act(() => reachEnd());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't load more",
  );
  expect(titles()).toEqual(["Product a"]);
  down = false;
  act(() => screen.getByRole("button", { name: "Try again" }).click());
  await screen.findByText("Product b");
});

const sidebar = () => within(screen.getByRole("complementary"));
const url = () => onUrlUpdate.mock.lastCall![0].searchParams;
const click = (name: string | RegExp, role = "button") =>
  act(() => sidebar().getByRole(role, { name }).click());

it("restores the filters from the URL, and clears them", async () => {
  const fetch = show(
    "?category=shirts&brand=nike&attrs=size:m&price_min=2000",
    () => page(["a"], null, 1),
  );
  await screen.findByText("Product a");
  expect(screen.getAllByRole("heading", { name: "Shirts" })).not.toHaveLength(
    0,
  );
  expect(sidebar().getByRole("checkbox", { name: /Nike/ })).toBeChecked();
  expect(sidebar().getByRole("button", { name: "M" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(sidebar().getByRole("textbox", { name: "Price From" })).toHaveValue(
    "20",
  );
  for (const chip of ["Shirts", "Nike", "Size: M", "$20 – $1,000"]) {
    expect(
      screen.getAllByRole("button", { name: `Remove ${chip}` }),
    ).not.toHaveLength(0);
  }
  expect(fetch.mock.calls[0]![0]).toContain("category=shirts&brand=nike");

  // One at a time, or all of them with the category.
  act(() =>
    screen.getAllByRole("button", { name: "Remove Shirts" })[0]!.click(),
  );
  await waitFor(() => expect(url().has("category")).toBe(false));
  expect(url().get("brand")).toBe("nike");
  click("Clear all");
  await waitFor(() => expect(url().toString()).toBe(""));
});

it("adds filters, but none that would leave nothing", async () => {
  show("?category=shirts", () => page(["a"], null, 1));
  await screen.findByText("Product a");
  click(/Puma/, "checkbox");
  click("3XL");
  click("With warranty", "switch");
  expect(onUrlUpdate).not.toHaveBeenCalled();

  click(/Nike/, "checkbox");
  await waitFor(() => expect(url().get("brand")).toBe("nike"));
  click("M");
  await waitFor(() => expect(url().get("attrs")).toBe("size:m"));
  // Another category keeps the brand.
  click(/^Shoes/);
  await waitFor(() => expect(url().get("category")).toBe("shoes"));
  expect(url().get("brand")).toBe("nike");
});

it("takes attributes the category doesn't have out of the URL", async () => {
  const fetch = show("?category=shirts&brand=nike&attrs=size:m;ram:8_gb", () =>
    page(["a"], null, 1),
  );
  await waitFor(() => expect(url().get("attrs")).toBe("size:m"));
  expect(url().get("brand")).toBe("nike");
  // The answer is the same without them.
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("says when the filters leave nothing", async () => {
  show("?category=shirts&rating=4", () => page([], null, 0));
  expect(
    await screen.findByText("No products match these filters"),
  ).toBeVisible();
  act(() => screen.getByRole("button", { name: "Clear all filters" }).click());
  await waitFor(() => expect(url().has("rating")).toBe(false));
});

it("keeps the category in the path of its own page", async () => {
  pathname = "/categories/shirts";
  window.history.replaceState(null, "", "/categories/shirts?attrs=size:m");
  const replace = vi.spyOn(window.history, "replaceState");
  const fetch = show("?brand=nike", () => page(["a"], null, 1));
  await screen.findByText("Product a");
  expect(fetch.mock.calls[0]![0]).toContain("category=shirts&brand=nike");
  // What is above it, as its own page.
  expect(screen.getByRole("link", { name: "Men's" })).toHaveAttribute(
    "href",
    "/categories/men",
  );

  click(/^Shoes/);
  expect(replace).toHaveBeenLastCalledWith(
    null,
    "",
    "/categories/shoes?attrs=size:m",
  );
  // Other filters go in the query, as everywhere.
  click(/Nike/, "checkbox");
  await waitFor(() => expect(url().has("brand")).toBe(false));
  // Nothing chosen: every product.
  click("Clear all");
  expect(replace).toHaveBeenLastCalledWith(null, "", "/products");
  replace.mockRestore();
});

it("shows a brand's own list, without brand as a filter", async () => {
  pathname = "/brands/nike";
  const category = (slug: string, name: string) => ({
    slug,
    name,
    shortName: name,
    icon: null,
    productCount: 2,
  });
  const fetch = show("", () => page(["a"], null, 1), {
    slug: "nike",
    name: "Nike",
    logo: null,
    letter: "N",
    productCount: 9,
    storeCount: 2,
    topImages: [],
    hasDeals: true,
    departments: [{ slug: "men", name: "Men's" }],
    categories: [category("shirts", "Shirts"), category("shoes", "Shoes")],
    description: "Shoes for every day.",
    rating: { avg: 4.5, count: 12 },
    dealCount: 3,
  });
  await screen.findByText("Product a");
  expect(fetch.mock.calls[0]![0]).toContain("&brand=nike");
  expect(screen.getByRole("heading", { level: 1, name: "Nike" })).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "All Nike products" }),
  ).toBeVisible();
  expect(sidebar().queryByRole("checkbox", { name: /Nike/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Remove Nike" })).toBeNull();

  const header = within(screen.getByRole("region", { name: "Nike" }));
  const shoes = header.getByRole("button", { name: /^Shoes/ });
  act(() => shoes.click());
  await waitFor(() => expect(url().toString()).toBe("category=shoes"));
  expect(shoes).toHaveAttribute("aria-pressed", "true");
  expect(fetch.mock.lastCall![0]).toContain("category=shoes&brand=nike");
  act(() => shoes.click());
  await waitFor(() => expect(url().has("category")).toBe(false));
});

/** A deals answer: each one's seconds left. */
const dealsPage = (left: Record<string, number>, total?: number) => {
  const endsAt = (s: number) => new Date(Date.now() + s * 1000).toISOString();
  const ends = Object.values(left);
  return Response.json({
    data: Object.entries(left).map(([id, s]) => ({
      ...card(id),
      discountPct: 25,
      soldPct: 64,
      saleEndsAt: endsAt(s),
    })),
    meta: {
      nextCursor: null,
      total: total ?? ends.length,
      facets: FACETS,
      deals: {
        total: total ?? ends.length,
        maxDiscountPct: 35,
        nextEndsAt: ends.length ? endsAt(Math.min(...ends)) : null,
      },
    },
  });
};

it("lists the flash deals with their own sorts and quick filters", async () => {
  pathname = "/deals";
  const fetch = show(
    "?q=sony&sort=top-rated",
    () => dealsPage({ a: 95_000, b: 99_000 }),
    undefined,
    true,
  );
  await screen.findByText("Product a");
  expect(fetch.mock.calls[0]![0]).toContain(
    "/deals?sort=biggest-discount&facets=1",
  );
  expect(
    pills()
      .getAllByRole("radio")
      .map((r) => r.textContent),
  ).toEqual([
    "Biggest discount",
    "Ending soon",
    "Best selling",
    "Lowest price",
    "Newest",
  ]);
  const band = within(screen.getByRole("region", { name: "Flash deals" }));
  expect(band.getByText(/Up to/)).toHaveTextContent("Up to 0.35 off");
  expect(band.getByRole("timer")).toHaveAccessibleName(
    /^Ends in 1 days 2 hours/,
  );
  expect(screen.getAllByRole("article")[0]).toHaveTextContent("0.64 sold");
  // Nothing is 50% off here, and everything is on sale.
  expect(screen.queryByRole("button", { name: /^(50%|On sale)/ })).toBeNull();

  act(() => pills().getByRole("radio", { name: "Ending soon" }).click());
  await waitFor(() => expect(url().get("sort")).toBe("ending-soon"));
  expect(fetch.mock.lastCall![0]).toContain("/deals?sort=ending-soon");
});

it("drops a deal as it ends, and asks until the server agrees", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const answers = [
      dealsPage({ a: 3, b: 600 }),
      // A cache that is behind.
      dealsPage({ a: 0, b: 600 }),
      dealsPage({ b: 600 }),
    ];
    const last = dealsPage({ b: 600 });
    const fetch = show(
      "",
      () => answers.shift() ?? last.clone(),
      undefined,
      true,
    );
    await screen.findByText("Product a");
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(fetch).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(fetch).toHaveBeenCalledTimes(3);
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(titles()).toEqual(["Product b"]);
  } finally {
    vi.useRealTimers();
  }
});

it("says when there are no deals", async () => {
  show("", () => dealsPage({}), undefined, true);
  expect(await screen.findByText("No deals right now")).toBeVisible();
  expect(screen.getByRole("link", { name: "All products" })).toHaveAttribute(
    "href",
    "/products",
  );
});

import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";

import { ProductsView } from "./products-view";

vi.mock("~/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("next/image", () => ({ default: () => null }));
// jsdom can't tell what is in view, which starts the counting numbers.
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
const page = (ids: string[], nextCursor: string | null, total: number) =>
  Response.json({ data: ids.map(card), meta: { nextCursor, total } });

/** The sentinel under the grid comes into view. */
let reachEnd: () => void;
const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

beforeEach(() => {
  onUrlUpdate.mockClear();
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
          <ProductsView />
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

import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { StoreFacets } from "~/modules/stores/types";

import { StoresView } from "./stores-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/stores",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const FACETS: StoreFacets = {
  categories: [
    { slug: "electronics", name: "Electronics", count: 2 },
    { slug: "books", name: "Books", count: 0 },
  ],
  countries: [{ code: "IQ", name: "Iraq", count: 2 }],
  rating: { 4.5: 1, 4: 2 },
  type: { official: 1, company: 1, individual: 0 },
  deals: 1,
  fast1d: 1,
};
const page = (names: string[], nextCursor: string | null, total: number) =>
  Response.json({
    data: names.map((name) => ({
      slug: name,
      name,
      isPlatform: false,
      logo: null,
      description: null,
      city: "Erbil",
      country: "Iraq",
      rating: { avg: 0, count: 0 },
      salesCount: 1,
      productCount: 1,
      likes: 0,
    })),
    meta: { nextCursor, total, facets: FACETS },
  });

let reachEnd: () => void;
const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
const url = () => onUrlUpdate.mock.lastCall![0].searchParams.toString();

beforeEach(() => {
  onUrlUpdate.mockClear();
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

vi.mock("~/widgets/stories/store-stories", () => ({
  useStoryLogos: () => ({
    logoFor: (_store: unknown, _size: number, plain: React.ReactNode) => plain,
    viewer: null,
  }),
}));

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
          <StoresView />
        </QueryClientProvider>
      </NextIntlClientProvider>
    </NuqsTestingAdapter>,
  );
  return fetch;
}
const sidebar = () => within(screen.getByRole("complementary"));
const click = (name: string | RegExp, role = "button") =>
  act(() => sidebar().getByRole(role, { name }).click());

it("loads the next page near the end, and says when it's over", async () => {
  show("", (query) =>
    query.get("cursor") ? page(["b", "c"], null, 3) : page(["a", "b"], "x", 3),
  );
  await screen.findByRole("link", { name: "a" });
  act(() => reachEnd());
  await screen.findByRole("link", { name: "c" });
  expect(screen.getAllByRole("article")).toHaveLength(3);
  expect(await screen.findByText(/You've seen all/)).toHaveTextContent(
    "You've seen all 3 stores",
  );
});

it("reads the URL, without what the API would refuse", async () => {
  const fetch = show(
    "?cat=electronics,A%20b&country=IQ,Iraq&rating=4.5&type=company,shop&deals=true&sort=x",
    () => page(["a"], null, 1),
  );
  await screen.findByRole("link", { name: "a" });
  expect(decodeURIComponent(fetch.mock.calls[0]![0])).toContain(
    "/stores?sort=popular&cat=electronics&country=IQ&rating=4.5&type=company&deals=1&facets=1",
  );
  for (const chip of [
    "Electronics",
    "Iraq",
    "Company",
    "4.5 stars & up",
    "Has deals now",
  ]) {
    expect(
      screen.getAllByRole("button", { name: `Remove ${chip}` }),
    ).not.toHaveLength(0);
  }
  // Those on aren't offered again.
  expect(screen.queryByRole("button", { name: "Has deals now" })).toBeNull();
  expect(
    screen.getByRole("button", { name: "Ships within 1 day" }),
  ).toBeInTheDocument();
});

it("sets and clears filters, but none that would leave nothing", async () => {
  show("", () => page(["a"], null, 1));
  await screen.findByRole("link", { name: "a" });
  click(/Books/, "checkbox");
  click("Individual");
  expect(onUrlUpdate).not.toHaveBeenCalled();
  click(/Electronics/, "checkbox");
  await waitFor(() => expect(url()).toBe("cat=electronics"));
  click("Official");
  await waitFor(() => expect(url()).toBe("cat=electronics&type=official"));
  click("Clear all");
  await waitFor(() => expect(url()).toBe(""));
});

it("searches once the typing pauses, and clears it when nothing matches", async () => {
  const fetch = show("", (query) =>
    query.has("q") ? page([], null, 0) : page(["a"], null, 1),
  );
  await screen.findByRole("link", { name: "a" });
  const [field] = screen.getAllByRole("searchbox", {
    name: "Search stores by name",
  });
  for (const value of ["t", "te", "tec"]) {
    fireEvent.change(field!, { target: { value } });
  }
  expect(field).toHaveValue("tec");
  expect(
    await screen.findByText("No stores match these filters"),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.lastCall![0]).toContain("q=tec");

  act(() => screen.getByRole("button", { name: "Clear all filters" }).click());
  await screen.findByRole("link", { name: "a" });
  expect(field).toHaveValue("");
});

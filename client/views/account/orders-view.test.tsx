import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { OrderCard } from "~/modules/orders/types";

import { OrdersView } from "./orders-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account/orders",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const COUNTS = { active: 1, unpaid: 1, delivered: 30, cancelled: 0 };
const order = (
  number: string,
  status: OrderCard["status"],
  more: Partial<OrderCard> = {},
): OrderCard => ({
  id: number,
  number,
  status,
  total: 12_999,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
  paymentStatus: "pending",
  createdAt: "2026-12-13T10:00:00.000Z",
  paymentMethod: "gateway",
  paidAt: null,
  shipments: [
    {
      id: `${number}-s`,
      store: { name: "Vendora" },
      status: "sending",
      since: "2026-12-14T10:00:00.000Z",
    },
  ],
  items: [
    {
      title: "Phone",
      image: "/p.png",
      qty: 2,
      product: { id: "p1", slug: "phone" },
    },
  ],
  ...more,
});
const answer = (data: OrderCard[], page = 1, total = data.length) =>
  Response.json({
    data,
    meta: {
      page,
      limit: 20,
      total,
      totalPages: Math.ceil(total / 20),
      counts: COUNTS,
    },
  });

let reachEnd: () => void;
const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
beforeEach(() => {
  onUrlUpdate.mockClear();
  document.cookie = "csrf_token=t";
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
  respond: (query: URLSearchParams, path: string) => Response,
  phone = false,
) {
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: phone && media.includes("767"),
    media,
    addEventListener() {},
    removeEventListener() {},
  }));
  const fetch = vi.fn((url: string) => {
    const { pathname, searchParams } = new URL(url, "http://x");
    return Promise.resolve(
      pathname.endsWith("/me/summary")
        ? Response.json({ data: { balance: 0, orders: {} } })
        : respond(searchParams, pathname),
    );
  });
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
          <OrdersView />
        </QueryClientProvider>
      </NextIntlClientProvider>
    </NuqsTestingAdapter>,
  );
  return fetch;
}

it("shows each tab's orders with what can be done with them", async () => {
  const fetch = show("?tab=unpaid", (query) =>
    query.get("tab") === "unpaid"
      ? answer([order("VD-26-000003", "pending_payment")])
      : answer([order("VD-26-000004", "completed", { paidAt: "x" })]),
  );
  const card = within(await screen.findByRole("article"));
  expect(card.getByText("Waiting for payment")).toBeInTheDocument();
  expect(card.getByRole("timer")).toHaveTextContent(/Pay within \d+:\d\d/);
  expect(card.getByText("×2")).toBeInTheDocument();
  expect(
    card.getByRole("link", { name: "Details" }).querySelector("svg"),
  ).not.toBeNull();
  expect(card.getByRole("button", { name: "Pay $129.99" })).toBeInTheDocument();
  expect(
    card.getByRole("button", { name: "Cancel order" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("tab", { name: /Delivered\s*30/ }),
  ).toBeInTheDocument();

  act(() => screen.getByRole("tab", { name: /Delivered/ }).click());
  await waitFor(() =>
    expect(onUrlUpdate.mock.lastCall![0].queryString).toBe("?tab=delivered"),
  );
  const done = within(await screen.findByRole("article"));
  expect(done.getByRole("link", { name: "Write a review" })).toHaveAttribute(
    "href",
    "/p/p1/phone#reviews",
  );
  expect(fetch.mock.lastCall![0]).toContain("tab=delivered");
});

it("pages on desktop and loads more on phones", async () => {
  const many = (from: number) =>
    Array.from({ length: 20 }, (_, i) => order(`VD-${from + i}`, "paid"));
  show("?page=2", (query) =>
    answer(
      query.get("page") === "2" ? [order("VD-99", "paid")] : many(0),
      Number(query.get("page")),
      21,
    ),
  );
  expect(await screen.findByText(/Showing/)).toHaveTextContent(
    "Showing 21–21 of 21",
  );
  act(() => screen.getByRole("button", { name: "1" }).click());
  await waitFor(() =>
    expect(onUrlUpdate.mock.lastCall![0].queryString).toBe(""),
  );
});

it("loads the next page near the end on phones", async () => {
  const fetch = show(
    "",
    (query) =>
      query.get("page") === "2"
        ? answer([order("VD-99", "paid")], 2, 21)
        : answer(
            Array.from({ length: 20 }, (_, i) => order(`VD-${i}`, "paid")),
            1,
            21,
          ),
    true,
  );
  await screen.findAllByRole("article");
  expect(screen.getByText("Loading more…")).toBeInTheDocument();
  act(() => reachEnd());
  await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(21));
  expect(screen.queryByText("Loading more…")).toBeNull();
  expect(fetch.mock.calls.some(([url]) => url.includes("page=2"))).toBe(true);
});

it("says when nothing matches the search", async () => {
  show("?q=zz", () => answer([]));
  expect(await screen.findByText("No order matches “zz”")).toBeInTheDocument();
});

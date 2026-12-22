import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { Notification } from "~/modules/notifications/types";

import { NotificationsView } from "./notifications-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account/notifications",
}));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const notification = (
  id: string,
  product: string,
  readAt: string | null,
): Notification => ({
  id,
  category: "reviews",
  type: "review.approved",
  params: { product },
  link: "/p/1/mug",
  readAt,
  createdAt: new Date().toISOString(),
});
const SETTINGS = {
  orders: true,
  payments: true,
  requests: true,
  qa: true,
  reviews: true,
  seller: true,
  admin: true,
  promotions: true,
  security: true,
};

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  document.cookie = "csrf_token=t";
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
  }));
  fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.includes("/notifications/settings"))
      return Promise.resolve(
        Response.json({
          data:
            init?.method === "PUT"
              ? { ...SETTINGS, ...(JSON.parse(init.body as string) as object) }
              : SETTINGS,
        }),
      );
    if (url.includes("/unread-count"))
      return Promise.resolve(Response.json({ data: { count: 1 } }));
    if (url.includes("/notifications?"))
      return Promise.resolve(
        Response.json({
          data: [
            notification("a", "Mug", null),
            notification("b", "Lamp", "2026-12-20T10:00:00.000Z"),
          ],
          meta: {
            nextCursor: null,
            page: 1,
            limit: 20,
            total: 2,
            totalPages: 1,
          },
        }),
      );
    return Promise.resolve(
      Response.json({ data: { user: { role: "user", storeId: null } } }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});

function show(search = "") {
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  render(
    <NuqsTestingAdapter searchParams={search}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <QueryClientProvider client={client}>
          <NotificationsView />
        </QueryClientProvider>
      </NextIntlClientProvider>
    </NuqsTestingAdapter>,
  );
}

const urls = () => fetchMock.mock.calls.map(([url]) => String(url));

it("lists them with the unread one marked, and filters by category", async () => {
  show();
  const mug = (await screen.findByText(/Your review of Mug/)).closest("a")!;
  expect(
    mug.querySelector('[aria-label="Unread"]:not([aria-hidden="true"])'),
  ).toBeTruthy();
  const lamp = screen.getByText(/Your review of Lamp/).closest("a")!;
  expect(
    lamp.querySelector('[aria-label="Unread"]:not([aria-hidden="true"])'),
  ).toBeNull();
  expect(screen.getByRole("tab", { name: /Unread/ })).toHaveTextContent("1");
  expect(
    screen.getAllByRole("button", { name: "Mark all as read" }).length,
  ).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: "Security" }));
  await waitFor(() =>
    expect(urls().some((u) => u.includes("category=security"))).toBe(true),
  );
});

it("turns a category off from the settings tab", async () => {
  show("?tab=settings");
  const reviews = await screen.findByRole("switch", { name: /Reviews/ });
  expect(reviews).toHaveAttribute("aria-checked", "true");
  // Security is there; seller and admin toggles only for who gets them.
  expect(screen.getByRole("switch", { name: /Security/ })).toBeTruthy();
  expect(screen.queryByRole("switch", { name: /Selling/ })).toBeNull();

  fireEvent.click(reviews);
  await waitFor(() => expect(reviews).toHaveAttribute("aria-checked", "false"));
  const put = fetchMock.mock.calls.find(
    ([, init]) => (init as RequestInit | undefined)?.method === "PUT",
  )!;
  expect(JSON.parse((put[1] as RequestInit).body as string)).toEqual({
    reviews: false,
  });
});

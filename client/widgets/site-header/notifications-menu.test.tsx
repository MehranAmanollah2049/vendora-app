import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";
import type { Notification } from "~/modules/notifications/types";

import { NotificationsMenu } from "./notifications-menu";

vi.mock("~/i18n/navigation", () => ({
  Link: ({ href, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...props}
    />
  ),
}));

const item = (
  id: string,
  fields: Partial<Notification> = {},
): Notification => ({
  id,
  category: "reviews",
  type: "review.approved",
  params: { product: `Mug ${id}` },
  link: `/products/mug-${id}`,
  readAt: null,
  createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
  ...fields,
});

/** A tiny server: reading changes what the next request answers. */
let items: Notification[];
const posts: string[] = [];
beforeEach(() => {
  posts.length = 0;
  document.cookie = "csrf_token=t";
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      posts.push(url);
      const readAt = new Date().toISOString();
      items = items.map((n) =>
        url.endsWith("/read-all") || url.includes(n.id) ? { ...n, readAt } : n,
      );
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    const data = url.endsWith("/unread-count")
      ? { count: items.filter((n) => !n.readAt).length }
      : items;
    return Promise.resolve(Response.json({ data }));
  });
});

async function open(unread: number) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <NotificationsMenu as="popover" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  const name = unread ? `Notifications, ${unread} unread` : "Notifications";
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name }));
  return user;
}

it("lists the latest, and marks them all as read", async () => {
  items = [
    item("a"),
    item("b", { category: "security", type: "a.newer.type", params: {} }),
  ];
  const user = await open(2);
  expect(
    await screen.findByText("Your review of Mug a is now on the product page."),
  ).toBeInTheDocument();
  // A type this build doesn't know still shows something.
  expect(screen.getByText("New notification")).toBeInTheDocument();
  expect(screen.getAllByText("10 min")).toHaveLength(2);

  await user.click(screen.getByRole("button", { name: "Mark all as read" }));
  await waitFor(() =>
    expect(screen.queryByRole("img", { name: "Unread" })).toBeNull(),
  );
  expect(posts).toEqual(["/api/v1/notifications/read-all"]);
  expect(
    screen.getByRole("button", { name: "Mark all as read" }),
  ).toBeDisabled();
});

it("reads a notification when it is opened", async () => {
  items = [item("a"), item("b")];
  const user = await open(2);
  const row = await screen.findByRole("link", { name: /Mug a/ });
  expect(row).toHaveAttribute("href", "/products/mug-a");
  await user.click(row);
  expect(
    await screen.findByRole("button", { name: "Notifications, 1 unread" }),
  ).toBeInTheDocument();
  expect(posts).toEqual(["/api/v1/notifications/a/read"]);
});

it("opens straight into the empty state, with no skeleton", async () => {
  items = [];
  // The worst case: opened before the list arrived.
  const answer = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (url: string) => {
    if (!url.endsWith("/unread-count")) await held;
    return answer(url);
  });
  await open(0);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(document.querySelector("[data-slot=skeleton]")).toBeNull();
  release();
  expect(await screen.findByText("No notifications yet")).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "See all notifications" }),
  ).toBeNull();
});

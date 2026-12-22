import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";
import { authKeys } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";
import { notificationKeys } from "~/modules/notifications/keys";

import { HeaderActions } from "./header-actions";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/deals",
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
}));

// Its cart has its own tests, in modules/cart.
vi.mock("./cart-menu", () => ({ CartMenu: () => null }));

const USER: User = {
  id: "1",
  name: "Alex Morgan",
  email: "alex@example.com",
  role: "user",
  storeId: null,
  avatarUrl: null,
  locale: "en",
  createdAt: "2026-01-01T00:00:00.000Z",
};

/** `undefined`: not known yet, so it is fetched. */
function renderActions(me: User | null | undefined) {
  const client = new QueryClient();
  client.setQueryData(authKeys.me(), me);
  // The bell's own requests are tested in notifications-menu.test.tsx.
  client.setQueryDefaults(notificationKeys.all, { staleTime: Infinity });
  client.setQueryData(notificationKeys.unreadCount(), 0);
  client.setQueryData(notificationKeys.latest(), []);
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <HeaderActions />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
  Promise.resolve(Response.json({ data: { user: USER } })),
);

beforeEach(() => {
  router.replace.mockClear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  document.cookie = "csrf_token=t";
  window.history.replaceState(null, "", "/deals?page=2");
});

async function pickPersian(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Language: English" }));
  await user.click(await screen.findByRole("button", { name: "فارسی" }));
}

describe("HeaderActions", () => {
  it("offers guests only sign-in, and brings them back", () => {
    renderActions(null);
    expect(
      screen.getByRole("link", { name: "Sign in or create an account" }),
    ).toHaveAttribute("href", "/login?returnTo=%2Fdeals");
    expect(screen.queryByRole("button", { name: "Notifications" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
  });

  it("shows the bell and the account button before the profile arrives", async () => {
    document.cookie = "csrf_token=; max-age=0";
    renderActions(undefined);
    const signIn = { name: "Sign in or create an account" };
    expect(screen.getByRole("link", signIn)).toBeInTheDocument();
    cleanup();

    document.cookie = "csrf_token=t";
    const user = renderActions(undefined);
    expect(screen.queryByRole("link", signIn)).toBeNull();
    expect(document.querySelector("[data-slot=skeleton]")).toBeNull();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeVisible();
    const account = screen.getByRole("button", { name: "Account menu" });
    expect(screen.queryByText(USER.name)).toBeNull();
    await user.click(account);
    expect(await screen.findByText(USER.name)).toBeInTheDocument();
    // The same button all along, so an open menu stays open.
    expect(account).toBeInTheDocument();
  });

  it("shows the panels a person can open", async () => {
    const user = renderActions({ ...USER, storeId: "s1" });
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(
      await screen.findByRole("link", { name: "Seller panel" }),
    ).toHaveAttribute("href", "/seller");
    expect(screen.queryByRole("link", { name: "Admin panel" })).toBeNull();
  });

  it("signs out without leaving the page", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const user = renderActions(USER);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("link", { name: "Sign in or create an account" }),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/v1/auth/logout");
    expect(window.location.pathname).toBe("/deals");
  });

  it("stays signed in when signing out fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const user = renderActions(USER);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      screen.getByRole("button", { name: "Account menu" }),
    ).toBeInTheDocument();
  });

  it("switches language on the same page and saves it when signed in", async () => {
    const user = renderActions(USER);
    await pickPersian(user);
    expect(router.replace).toHaveBeenCalledWith("/deals?page=2", {
      locale: "fa",
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/me");
    expect(init).toMatchObject({ method: "PATCH", body: '{"locale":"fa"}' });
  });

  it("saves nothing for a guest", async () => {
    const user = renderActions(null);
    await pickPersian(user);
    expect(router.replace).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

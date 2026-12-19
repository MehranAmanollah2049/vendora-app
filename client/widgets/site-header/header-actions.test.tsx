import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";
import { authKeys } from "~/modules/auth/queries";
import type { User } from "~/modules/auth/types";

import { HeaderActions } from "./header-actions";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/deals",
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
}));

const USER: User = {
  id: "1",
  name: "Alex Morgan",
  email: "alex@example.com",
  role: "user",
  storeId: null,
  avatarUrl: null,
  locale: "en",
};

function renderActions(me: User | null) {
  const client = new QueryClient();
  client.setQueryData(authKeys.me(), me);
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
    expect(screen.queryByRole("link", { name: "Notifications" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Account menu" })).toBeNull();
  });

  it("shows the panels a person can open", async () => {
    const user = renderActions({ ...USER, storeId: "s1" });
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(
      await screen.findByRole("link", { name: "Seller panel" }),
    ).toHaveAttribute("href", "/seller");
    expect(screen.queryByRole("link", { name: "Admin panel" })).toBeNull();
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

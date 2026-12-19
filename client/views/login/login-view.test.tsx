import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as Telegram from "~/lib/telegram";
import messages from "~/messages/en.json";
import { Toaster } from "~/ui/sonner";

import { LoginView } from "./login-view";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

// Telegram's script is faked as it behaves: it opens the popup at once and
// calls back with a result, or never when the popup was blocked.
const popup = vi.hoisted(() => ({
  result: {} as { id_token?: string; error?: string },
}));
vi.mock("~/lib/telegram", async (original) => ({
  ...(await original<typeof Telegram>()),
  loadTelegramLogin: () =>
    Promise.resolve({
      auth: (_options: object, callback: (result: object) => void) => {
        if (window.open("https://oauth.telegram.org/auth"))
          callback(popup.result);
      },
    }),
}));

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderView() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <LoginView />
        <Toaster dir="ltr" closeLabel="Close" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

/** Rendered for phones and for desktop; CSS shows one of them. */
const telegramButton = () =>
  screen.getAllByRole("button", { name: "Telegram" })[0]!;

beforeEach(() => {
  router.replace.mockClear();
  window.history.replaceState(null, "", "/login?returnTo=%2Fcart");
  vi.stubGlobal(
    "open",
    vi.fn(() => ({}) as Window),
  );
  popup.result = { id_token: "token" };
});
afterEach(() => {
  toast.dismiss();
});

describe("Telegram sign-in", () => {
  it("sends the ID token and goes back to where they were", async () => {
    const fetchMock = stubFetch(200, { data: { user: { id: "u1" } } });
    const user = renderView();
    await user.click(telegramButton());
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/cart"));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/telegram");
    expect(JSON.parse(init!.body as string)).toEqual({ idToken: "token" });
  });

  it("says when no account connected this Telegram", async () => {
    stubFetch(401, { error: { code: "TELEGRAM_NOT_LINKED", message: "x" } });
    const user = renderView();
    await user.click(telegramButton());
    expect(
      await screen.findByText(messages.auth.errors.telegramNotLinked),
    ).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
    expect(telegramButton()).not.toHaveAttribute("aria-busy");
  });

  it("says when the browser blocked the popup", async () => {
    vi.stubGlobal(
      "open",
      vi.fn(() => null),
    );
    const user = renderView();
    await user.click(telegramButton());
    expect(
      await screen.findByText(messages.auth.errors.popupBlocked),
    ).toBeInTheDocument();
  });

  it("says nothing when the person closes the popup", async () => {
    popup.result = { error: "popup_closed" };
    const fetchMock = stubFetch(200, {});
    const user = renderView();
    await user.click(telegramButton());
    await waitFor(() =>
      expect(telegramButton()).not.toHaveAttribute("aria-busy"),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});

it("reports a failed Google sign-in once and cleans the URL", async () => {
  window.history.replaceState(
    null,
    "",
    "/login?error=oauth_failed&returnTo=%2Fcart",
  );
  renderView();
  expect(
    await screen.findByText(messages.auth.errors.googleFailed),
  ).toBeInTheDocument();
  expect(window.location.search).toBe("?returnTo=%2Fcart");
});

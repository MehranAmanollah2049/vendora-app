import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";

import messages from "~/messages/en.json";

import { ConfirmEmailView } from "./confirm-email-view";

vi.mock("~/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

/** Opens the link with `answer` as the server's reply. */
function open(answer: [number, unknown?], query = "?token=abc") {
  window.history.replaceState(null, "", `/confirm-email${query}`);
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) => {
    const [status, body] = answer;
    return Promise.resolve(
      new Response(body ? JSON.stringify(body) : null, { status }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ConfirmEmailView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return fetchMock;
}

const error = (code: string) => ({
  error: { code, message: "", requestId: "r" },
});

it("confirms once and says which email signs in now", async () => {
  const fetchMock = open([200, { data: { email: "new@example.com" } }]);
  expect(
    await screen.findByRole("heading", { name: "Email changed" }),
  ).toBeInTheDocument();
  expect(screen.getByText("new@example.com")).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Go to your account" }),
  ).toHaveAttribute("href", "/account/profile");
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe("/api/v1/auth/verify-email");
  expect(JSON.parse(init!.body as string)).toEqual({ token: "abc" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("shows Link expired for a dead link", async () => {
  open([404, error("TOKEN_INVALID_OR_EXPIRED")]);
  expect(
    await screen.findByRole("heading", { name: "This link has expired" }),
  ).toBeInTheDocument();
});

it("asks nothing without a token", async () => {
  const fetchMock = open([200], "");
  expect(
    await screen.findByRole("heading", { name: "This link has expired" }),
  ).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("says when the address was taken meanwhile", async () => {
  open([409, error("EMAIL_TAKEN")]);
  expect(
    await screen.findByRole("heading", { name: "This email is taken" }),
  ).toBeInTheDocument();
});

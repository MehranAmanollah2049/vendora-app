import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";

import { ResetPasswordView } from "./reset-password-view";

vi.mock("~/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

type Answer = [status: number, body?: unknown];

const LIVE: Answer = [200, { data: { email: "person@example.com" } }];
const DEAD: Answer = [
  404,
  { error: { code: "TOKEN_INVALID_OR_EXPIRED", message: "", requestId: "r" } },
];

/** Opens the link; `check` and `save` are the server's answers. */
function open(check: Answer, save: Answer = [204], query = "?token=abc") {
  window.history.replaceState(null, "", `/reset-password${query}`);
  const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
    const [status, body] = url.endsWith("/check") ? check : save;
    return Promise.resolve(
      new Response(body ? JSON.stringify(body) : null, { status }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ResetPasswordView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { fetchMock, user: userEvent.setup() };
}

async function save(
  user: ReturnType<typeof userEvent.setup>,
  password: string,
  confirm = password,
) {
  await user.type(await screen.findByLabelText("New password"), password);
  await user.type(screen.getByLabelText("Confirm new password"), confirm);
  await user.click(screen.getByRole("button", { name: "Save new password" }));
}

const expired = () =>
  screen.findByRole("heading", { name: "This link has expired" });

describe("ResetPasswordView", () => {
  it("says whose password it is, saves it, then offers sign-in", async () => {
    const { fetchMock, user } = open(LIVE);
    expect(await screen.findByText("pe•••@example.com")).toBeInTheDocument();
    await save(user, "blue-lantern-42");
    expect(
      await screen.findByRole("heading", { name: "Password changed" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(url).toBe("/api/v1/auth/reset-password");
    expect(JSON.parse(init!.body as string)).toEqual({
      token: "abc",
      password: "blue-lantern-42",
    });
  });

  it("shows Link expired for a dead link, with a way to a new one", async () => {
    open(DEAD);
    expect(await expired()).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Send a new reset link" }),
    ).toHaveAttribute("href", "/forgot-password");
  });

  it("shows Link expired without a token, and asks nothing", async () => {
    const { fetchMock } = open(LIVE, [204], "");
    expect(await expired()).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows Link expired when the link dies before saving", async () => {
    const { user } = open(LIVE, DEAD);
    await save(user, "blue-lantern-42");
    expect(await expired()).toBeInTheDocument();
  });

  it.each([
    ["short1", "other", ["Use at least 8 characters", "don't match"]],
    ["blue-lantern-42", "blue-lantern", ["don't match"]],
    ["blue-lantern-42", " ", ["don't match"]],
  ])("refuses %s / %s", async (password, confirm, messages) => {
    const { fetchMock, user } = open(LIVE);
    await save(user, password, confirm);
    for (const message of messages) {
      expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses the account's email as the password", async () => {
    const { user } = open([200, { data: { email: "person1@example.com" } }]);
    await save(user, "Person1@example.com");
    expect(
      await screen.findByText("Don't use your email as your password"),
    ).toBeInTheDocument();
  });

  it("shows the server's refusal on the field", async () => {
    const { user } = open(LIVE, [
      422,
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "",
          details: { fields: { password: "Too common" } },
          requestId: "r",
        },
      },
    ]);
    await save(user, "password1");
    expect(await screen.findByText(/too common/)).toBeInTheDocument();
  });

  it("offers a retry when the check itself fails", async () => {
    open([500]);
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";
import { passwordStrength } from "~/modules/auth/schemas";

import { SignupView } from "./signup-view";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

function stubSignup(status: number, body: unknown) {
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
        <SignupView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

async function fill(user: ReturnType<typeof userEvent.setup>, pass: string) {
  await user.type(screen.getByLabelText("Full name"), "New Person");
  await user.type(screen.getByLabelText("Email"), "new@example.com");
  await user.type(screen.getByLabelText("Password"), pass);
  await user.click(screen.getByRole("button", { name: "Create account" }));
}

beforeEach(() => {
  router.push.mockClear();
  window.history.replaceState(null, "", "/signup?returnTo=%2Fcart");
});

describe("SignupView", () => {
  it("sends the account, then goes to the code page", async () => {
    const fetchMock = stubSignup(202, {
      data: { challenge: { purpose: "sign_up", email: "new@example.com" } },
    });
    const user = renderView();
    await fill(user, "granite-otter-42");
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        "/sign-in-code?returnTo=%2Fcart",
      ),
    );
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/auth/signup");
    expect(JSON.parse(init!.body as string)).toEqual({
      name: "New Person",
      email: "new@example.com",
      password: "granite-otter-42",
    });
  });

  it("shows what is missing and sends nothing", async () => {
    const fetchMock = stubSignup(202, {});
    const user = renderView();
    await user.type(screen.getByLabelText("Password"), "granite-otter");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your full name")).toBeInTheDocument();
    expect(screen.getByText("Enter your email")).toBeInTheDocument();
    expect(
      screen.getByText("Use both letters and numbers"),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's refusal of a common password on the field", async () => {
    stubSignup(422, {
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: { fields: { password: "This password is too common" } },
        requestId: "r1",
      },
    });
    const user = renderView();
    await fill(user, "password1");
    expect(
      await screen.findByText("This password is too common. Choose another"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveFocus();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe("passwordStrength", () => {
  it.each([
    ["", 0],
    ["abc", 1],
    ["granite42", 2],
    ["granite-42", 3],
    ["granite-otter-42", 4],
    ["گذرواژه۱۲۳", 2],
  ])("%s → %i", (password, strength) =>
    expect(passwordStrength(password)).toBe(strength),
  );
});

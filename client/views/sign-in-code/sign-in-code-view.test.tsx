import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";
import { TooltipProvider } from "~/ui/tooltip";

import { SignInCodeView } from "./sign-in-code-view";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

// The page reads `?step` from the address, as the router would give it.
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const challenge = (resendIn: number) => ({
  purpose: "sign_in",
  email: "user@example.com",
  codeExpiresAt: new Date(Date.now() + 600_000).toISOString(),
  resendAvailableAt: new Date(Date.now() + resendIn * 1000).toISOString(),
  attemptsLeft: 5,
  resendsLeft: 3,
});

/** Answers each call by "METHOD path"; records what was sent. */
function stubApi(answers: Record<string, () => [number, unknown]>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${String(url).replace("/api/v1", "")}`;
    const [status, body] = answers[key]!();
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const failure = (code: string, details?: object) => ({
  error: { code, message: code, details, requestId: "r1" },
});

function renderView() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <TooltipProvider>
          <SignInCodeView />
        </TooltipProvider>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  router.replace.mockClear();
  window.history.replaceState(null, "", "/sign-in-code?returnTo=%2Fcart");
});

describe("SignInCodeView", () => {
  it("asks for the app's code with 2FA on, and takes a recovery code instead", async () => {
    const tfa = { ...challenge(0), purpose: "two_factor", resendsLeft: 0 };
    const fetchMock = stubApi({
      "GET /auth/code": () => [200, { data: { challenge: tfa } }],
      "POST /auth/code/recovery": () => [
        200,
        { data: { user: { id: "1", name: "Alex", role: "user" } } },
      ],
    });
    renderView();
    expect(
      await screen.findByRole("heading", { name: "Enter your app code" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Resend code")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Use a recovery code" }),
    ).toHaveAttribute("href", "/sign-in-code?returnTo=%2Fcart&step=recovery");

    window.history.replaceState(
      null,
      "",
      "/sign-in-code?returnTo=%2Fcart&step=recovery",
    );
    const user = renderView();
    await user.type(
      (await screen.findAllByLabelText("Recovery code")).at(-1)!,
      "k7d2m-q4xa9{Enter}",
    );
    expect(
      (await screen.findAllByText("You're signed in")).length,
    ).toBeGreaterThan(0);
    const sent = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/auth/code/recovery"),
    );
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
      recoveryCode: "k7d2m-q4xa9",
    });
  });

  it("counts down tries on a wrong code, then signs in and goes back", async () => {
    const wrong: [number, unknown] = [
      401,
      failure("CODE_INVALID", { attemptsLeft: 4 }),
    ];
    const right: [number, unknown] = [
      200,
      { data: { user: { id: "1", name: "Alex", role: "user" } } },
    ];
    const replies = [wrong, right];
    stubApi({
      "GET /auth/code": () => [200, { data: { challenge: challenge(60) } }],
      "POST /auth/code/verify": () => replies.shift()!,
    });
    const user = renderView();
    const first = await screen.findByLabelText("Digit 1 of 6");
    const submit = screen.getByRole("button", { name: "Verify and sign in" });
    expect(submit).toHaveAttribute("aria-disabled", "true");

    await user.click(first);
    await user.keyboard("111111{Enter}");
    expect(
      await screen.findByText("That code is wrong. 4 tries left."),
    ).toBeInTheDocument();
    expect(first).toHaveValue("");
    expect(first).toHaveFocus();

    await user.keyboard("222222{Enter}");
    expect(await screen.findByText("You're signed in")).toBeInTheDocument();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/cart"), {
      timeout: 3000,
    });
  });

  it("asks to sign in again once the code stopped working", async () => {
    stubApi({
      "GET /auth/code": () => [200, { data: { challenge: challenge(60) } }],
      "POST /auth/code/verify": () => [401, failure("CODE_EXPIRED")],
    });
    const user = renderView();
    await user.click(await screen.findByLabelText("Digit 1 of 6"));
    await user.paste("111111");
    await user.keyboard("{Enter}");
    expect(
      await screen.findByRole("link", { name: "Sign in again" }),
    ).toHaveAttribute("href", "/login?returnTo=%2Fcart");
  });

  it("welcomes a new account after a sign-up", async () => {
    stubApi({
      "GET /auth/code": () => [
        200,
        { data: { challenge: { ...challenge(60), purpose: "sign_up" } } },
      ],
      "POST /auth/code/verify": () => [
        200,
        { data: { user: { id: "1", name: "Alex", role: "user" } } },
      ],
    });
    const user = renderView();
    await user.click(await screen.findByLabelText("Digit 1 of 6"));
    expect(screen.getByRole("link", { name: "Change email" })).toHaveAttribute(
      "href",
      "/signup?returnTo=%2Fcart",
    );
    await user.keyboard("111111{Enter}");
    expect(await screen.findByText("Welcome to Vendora")).toBeInTheDocument();
  });

  it("sends an ended sign-up back to the sign-up page", async () => {
    stubApi({
      "GET /auth/code": () => [
        200,
        { data: { challenge: { ...challenge(60), purpose: "sign_up" } } },
      ],
      "POST /auth/code/verify": () => [401, failure("CODE_EXPIRED")],
    });
    const user = renderView();
    await user.click(await screen.findByLabelText("Digit 1 of 6"));
    await user.keyboard("111111{Enter}");
    expect(
      await screen.findByRole("link", { name: "Sign up again" }),
    ).toHaveAttribute("href", "/signup?returnTo=%2Fcart");
  });

  it("offers a resend once the wait is over", async () => {
    const fetchMock = stubApi({
      "GET /auth/code": () => [200, { data: { challenge: challenge(0) } }],
      "POST /auth/code/resend": () => [
        202,
        { data: { challenge: challenge(60) } },
      ],
    });
    const user = renderView();
    await user.click(
      await screen.findByRole("button", { name: "Resend code" }),
    );
    expect(await screen.findByText("Resend code in")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("goes to the sign-in page when there is no pending code", async () => {
    stubApi({ "GET /auth/code": () => [404, failure("NOT_FOUND")] });
    renderView();
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/login?returnTo=%2Fcart"),
    );
  });
});

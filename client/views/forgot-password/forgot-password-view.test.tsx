import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";

import messages from "~/messages/en.json";

import { ForgotPasswordView } from "./forgot-password-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

function renderView() {
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(new Response(null, { status: 202 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ForgotPasswordView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { fetchMock, user: userEvent.setup() };
}

it("sends the email, then says a link may be on its way", async () => {
  const { fetchMock, user } = renderView();
  await user.type(screen.getByLabelText("Email"), " person@example.com ");
  await user.click(screen.getByRole("button", { name: "Send reset link" }));
  expect(
    await screen.findByRole("heading", { name: "Check your email" }),
  ).toBeInTheDocument();
  expect(screen.getByText("pe•••@example.com")).toBeInTheDocument();
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe("/api/v1/auth/forgot-password");
  expect(JSON.parse(init!.body as string)).toEqual({
    email: "person@example.com",
  });
});

it("checks the email before sending", async () => {
  const { fetchMock, user } = renderView();
  await user.type(screen.getByLabelText("Email"), "nope");
  await user.click(screen.getByRole("button", { name: "Send reset link" }));
  expect(await screen.findByText(/Enter a valid email/)).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

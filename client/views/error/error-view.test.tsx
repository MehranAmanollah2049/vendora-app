import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import { ApiError } from "~/lib/api-client";
import messages from "~/messages/en.json";
import { TabBar } from "~/widgets/phone-bars/tab-bar";

import { ErrorView } from "./error-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account",
}));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

function show(error: unknown, retry = vi.fn()) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ErrorView error={error} retry={retry} />
        <TabBar />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

it("retries, and copies the server's reference", async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  show(Object.assign(new Error("x"), { digest: "123" }), retry);
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();

  await user.click(screen.getByRole("button", { name: "Copy" }));
  await screen.findByRole("button", { name: /Copied/ });
  expect(await navigator.clipboard.readText()).toBe("ERR-123");
});

it("shows the API's request id, and no reference when there is none", () => {
  const { unmount } = show(
    new ApiError({ status: 500, code: "X", message: "x", requestId: "r-1" }),
  );
  expect(screen.getByText("ERR-r-1")).toBeVisible();
  unmount();
  show(new Error("in the browser"));
  expect(screen.queryByText("Reference")).toBeNull();
  expect(screen.queryByText(/contact support/)).toBeNull();
});

it("leaves no tab active while it is shown", () => {
  show(new Error("x"));
  expect(screen.getByRole("link", { name: "Account" })).not.toHaveAttribute(
    "aria-current",
  );
});

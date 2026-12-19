import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";

import messages from "~/messages/en.json";
import { authKeys } from "~/modules/auth/queries";
import { Toaster } from "~/ui/sonner";

import { notificationKeys } from "../keys";
import { LiveNotifications } from "./live-notifications";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({ useRouter: () => router }));

const realtime = vi.hoisted(() => {
  const stop = vi.fn();
  return {
    stop,
    listen: vi.fn(
      (_channel: string, _handler: (event: string, data: unknown) => void) =>
        stop,
    ),
  };
});
vi.mock("~/modules/realtime/client", () => realtime);

it("toasts a new notification, refreshes the bell, and View opens the page", async () => {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      Response.json({
        data: [
          {
            id: "n1",
            category: "security",
            type: "session.created",
            params: { method: "google", device: "Chrome on Windows" },
            link: "/account/profile",
            readAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    ),
  );
  const client = new QueryClient();
  client.setQueryData(authKeys.me(), { id: "u1" });
  client.setQueryData(notificationKeys.unreadCount(), 0);
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <LiveNotifications />
        <Toaster dir="ltr" closeLabel="Close" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  expect(realtime.listen.mock.calls[0]![0]).toBe("private-user-u1");
  act(() =>
    realtime.listen.mock.calls[0]![1]("notification.created", { id: "n1" }),
  );
  expect(
    await screen.findByText("New sign-in with Google"),
  ).toBeInTheDocument();
  expect(
    client.getQueryState(notificationKeys.unreadCount())?.isInvalidated,
  ).toBe(true);
  // Not userEvent: jsdom lacks the pointer capture Sonner asks for.
  fireEvent.click(screen.getByRole("button", { name: "View" }));
  expect(router.push).toHaveBeenCalledWith("/account/notifications");

  // Signing out stops listening.
  act(() => client.setQueryData(authKeys.me(), null));
  await waitFor(() => expect(realtime.stop).toHaveBeenCalled());
});

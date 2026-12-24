import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";

import messages from "~/messages/en.json";

import { AutoTimer } from "./admin-parts";

vi.mock("~/i18n/navigation", () => ({ Link: "a", useRouter: () => ({}) }));
const summary = vi.hoisted(() => ({ enabled: true }));
vi.mock("~/lib/api-client", () => ({
  api: { post: vi.fn(() => Promise.resolve()) },
}));
vi.mock("~/modules/admin/queries", () => ({
  adminKeys: { all: ["admin"] },
  useAdminSummary: () => ({
    data: { autoProcess: { enabled: summary.enabled, intervalSec: 10 } },
  }),
}));

afterEach(() => {
  vi.useRealTimers();
  summary.enabled = true;
});

const show = (at: string | null) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <AutoTimer at={at} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

it("counts down to the item's time, then says it is moving on", () => {
  vi.useFakeTimers({ now: Date.parse("2026-12-24T10:00:00Z") });
  const { unmount } = show("2026-12-24T10:01:05Z");
  // The digits roll: screen readers read the plain time.
  expect(screen.getByRole("timer").textContent).toContain(
    "Auto-approval in 1:05",
  );
  unmount();
  show("2026-12-24T09:59:00Z");
  expect(screen.getByRole("timer").textContent).toBe("Approving now…");
});

it("shows nothing while auto-process is off or the item has no timer", () => {
  show(null);
  expect(screen.queryByRole("timer")).toBeNull();
  summary.enabled = false;
  show("2026-12-24T10:01:05Z");
  expect(screen.queryByRole("timer")).toBeNull();
});

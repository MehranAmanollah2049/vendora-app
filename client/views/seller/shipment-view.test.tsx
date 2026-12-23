import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { SellerShipment } from "~/modules/seller/types";

import { SellerShipmentView } from "./shipment-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/seller/shipments/s1",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const at = (day: number) => `2026-12-${day}T10:00:00.000Z`;
let shipment: SellerShipment;
let sent: { path: string; body: unknown }[];
beforeEach(() => {
  document.cookie = "csrf_token=t";
  sent = [];
  shipment = {
    id: "s1",
    orderNumber: "VD-26-000042",
    paidAt: at(11),
    buyer: { name: "Alex Morgan", city: "Erbil" },
    status: "checking",
    history: [
      { status: "paid", at: at(11), by: "buyer" },
      { status: "checking", at: at(12), by: "seller" },
    ],
    tracking: null,
    items: [
      {
        title: "Headphones",
        image: "/p.png",
        variantLabel: "Black",
        qty: 1,
        unitPrice: 5_000,
      },
    ],
    subtotal: 5_000,
    sellerDiscount: 0,
    code: null,
    refund: 5_499,
    commissionRate: 0.05,
    commission: 250,
    sellerNet: 4_750,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url, "http://x").pathname;
      if (path.endsWith("/me")) {
        return Response.json({ data: { user: { id: "u1", storeId: "st1" } } });
      }
      if (path.endsWith("/tracking-number")) {
        return Response.json({ data: { trackingNumber: "VX0000000007" } });
      }
      if (path.endsWith("/status")) {
        const body = JSON.parse(String(init?.body)) as {
          trackingNumber: string;
        };
        sent.push({ path, body });
        shipment = {
          ...shipment,
          status: "sending",
          tracking: { number: body.trackingNumber, carrier: "Vendora Express" },
        };
      }
      return Response.json({ data: shipment });
    }),
  );
});

it("asks for a tracking number, prefilled, before marking it as sending", async () => {
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <SellerShipmentView id="s1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Mark as sending" }),
  );
  const dialog = await screen.findByRole("dialog");
  const input = within(dialog).getByLabelText("Tracking number");
  await waitFor(() =>
    expect((input as HTMLInputElement).value).toBe("VX0000000007"),
  );
  await userEvent.clear(input);
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Mark as sending" }),
  );
  expect(
    await within(dialog).findByText(
      "Use 6–30 letters, digits, spaces or dashes.",
    ),
  ).toBeTruthy();
  expect(sent).toEqual([]);

  await userEvent.type(input, "VX-42 OK");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Mark as sending" }),
  );
  await waitFor(() =>
    expect(sent).toEqual([
      {
        path: "/api/v1/seller/shipments/s1/status",
        body: { status: "sending", trackingNumber: "VX-42 OK" },
      },
    ]),
  );
  expect(await screen.findByText("VX-42 OK")).toBeTruthy();
  expect(
    await screen.findByRole("button", { name: "Mark as delivered" }),
  ).toBeTruthy();
});

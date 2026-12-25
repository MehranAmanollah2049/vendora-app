import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { OrderDetail } from "~/modules/orders/types";

import { OrderView } from "./order-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account/orders/o1",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const at = (day: number) => `2026-12-${day}T10:00:00.000Z`;
type Shipment = OrderDetail["shipments"][number];
const shipment = (
  id: string,
  status: Shipment["status"],
  more: Partial<Shipment> = {},
): Shipment => ({
  id,
  store: { name: `Store ${id}`, isPlatform: false, logo: null },
  arriveBy: at(20),
  status,
  history: [
    { status: "awaiting_payment", at: at(11), by: "buyer" },
    { status: "paid", at: at(11), by: "buyer" },
  ],
  tracking: null,
  shippingFee: 499,
  paid: 5_499,
  items: [
    {
      title: `Item ${id}`,
      image: "/p.png",
      qty: 1,
      variantLabel: "Black",
      unitPrice: 5_000,
      product: { id: "p1", slug: "item" },
    },
  ],
  ...more,
});

let order: OrderDetail;
let sent: { path: string; body: unknown }[];
beforeEach(() => {
  document.cookie = "csrf_token=t";
  sent = [];
  order = {
    id: "o1",
    number: "VD-26-000042",
    status: "paid",
    total: 10_998,
    expiresAt: at(11),
    paymentStatus: "paid",
    createdAt: at(11),
    paymentMethod: "gateway",
    paidAt: at(11),
    address: {
      label: "Home",
      recipientName: "Alex Morgan",
      city: "Erbil",
      line1: "60 Meter St",
      phone: "+9647500000101",
      country: "IQ",
    },
    totals: {
      itemsSubtotal: 10_000,
      discount: 0,
      shipping: 998,
      total: 10_998,
    },
    discountCode: null,
    refunded: 0,
    shipments: [
      shipment("a", "checking"),
      shipment("b", "sending", {
        tracking: { number: "VX-123", carrier: "Vendora Express" },
      }),
    ],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url, "http://x").pathname;
      if (path.endsWith("/countries")) return Response.json({ data: [] });
      if (path.endsWith("/discount")) {
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        sent.push({ path: `${init?.method} ${path}`, body });
        const code = (body as { code?: string } | null)?.code ?? null;
        order = {
          ...order,
          discountCode: code,
          totals: { ...order.totals, discount: code ? 1_000 : 0 },
        };
        return new Response(null, { status: 204 });
      }
      if (path.endsWith("/cancel")) {
        sent.push({ path, body: JSON.parse(String(init?.body)) });
        order = {
          ...order,
          refunded: 5_499,
          shipments: [
            shipment("a", "cancelled", {
              history: [
                ...order.shipments[0]!.history,
                { status: "cancelled", at: at(13), by: "buyer" },
              ],
            }),
            order.shipments[1]!,
          ],
        };
        return Response.json({ data: { order } });
      }
      return Response.json({ data: { order } });
    }),
  );
});

function show() {
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={client}>
        <OrderView id="o1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

it("cancels only what hasn't shipped, with a reason, and shows the refund", async () => {
  show();
  const first = await screen.findByRole("region", { name: "Shipment 1 of 2" });
  const second = screen.getByRole("region", { name: "Shipment 2 of 2" });
  expect(within(second).getByText("VX-123")).toBeTruthy();
  expect(
    within(second).queryByRole("button", { name: "Cancel shipment" }),
  ).toBeNull();
  expect(
    within(second).getByText("On its way, so it can no longer be cancelled."),
  ).toBeTruthy();
  expect(
    within(first).getByRole("listitem", { current: "step" }).textContent,
  ).toContain("Checking");

  await userEvent.click(
    within(first).getByRole("button", { name: "Cancel shipment" }),
  );
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("also for card payments");
  await userEvent.click(
    within(dialog).getByRole("radio", { name: "I found a better price" }),
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Cancel shipment" }),
  );

  await waitFor(() =>
    expect(sent).toEqual([
      { path: "/api/v1/shipments/a/cancel", body: { reason: "better_price" } },
    ]),
  );
  const now = await screen.findByRole("region", { name: "Shipment 1 of 2" });
  await waitFor(() =>
    expect(now.textContent).toContain("You cancelled it on Dec 13"),
  );
  expect(screen.getByText("Refunded to wallet")).toBeTruthy();
});

it("offers Pay and Cancel while unpaid, and no shipment cancel", async () => {
  order = {
    ...order,
    status: "pending_payment",
    paidAt: null,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    shipments: [shipment("a", "awaiting_payment", { history: [] })],
  };
  show();
  expect(await screen.findByText("Payment not finished")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Pay $109.98" })).toBeTruthy();
  expect(
    screen.getByText("Tracking starts once the order is paid."),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel shipment" })).toBeNull();
  expect(screen.getByText("Not paid yet")).toBeTruthy();
});

it("puts a discount code on an unpaid order and takes it off", async () => {
  order = {
    ...order,
    status: "pending_payment",
    paidAt: null,
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    shipments: [shipment("a", "awaiting_payment", { history: [] })],
  };
  show();
  const panel = await screen.findByRole("region", { name: "Discount code" });
  await userEvent.type(
    within(panel).getByRole("textbox", { name: "Discount code" }),
    "save10",
  );
  await userEvent.click(within(panel).getByRole("button", { name: "Apply" }));
  expect(await within(panel).findByText(/SAVE10 applied/)).toBeTruthy();
  await userEvent.click(
    within(panel).getByRole("button", { name: "Remove code" }),
  );
  await within(panel).findByRole("button", { name: "Apply" });
  expect(sent).toEqual([
    { path: "PUT /api/v1/orders/o1/discount", body: { code: "SAVE10" } },
    { path: "DELETE /api/v1/orders/o1/discount", body: null },
  ]);
});

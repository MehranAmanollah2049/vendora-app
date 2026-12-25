import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { OrderDetail } from "~/modules/orders/types";

import { ResultView } from "./result-view";

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/checkout",
  Link: ({ href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props} />
  ),
}));

vi.mock("~/widgets/phone-bars/language-and-bell", () => ({
  LanguageAndBell: () => null,
}));

const ORDER: OrderDetail = {
  id: "o1",
  number: "VD-26-000042",
  status: "pending_payment",
  total: 174_899,
  expiresAt: new Date(Date.now() + 13 * 60_000).toISOString(),
  paymentStatus: "pending",
  createdAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  paymentMethod: "gateway",
  paidAt: null,
  address: {
    label: "Home",
    recipientName: "Alex Morgan",
    city: "Erbil",
    line1: "60 Meter St",
    phone: "+9647500000101",
    country: "IQ",
  },
  totals: { itemsSubtotal: 174_899, discount: 0, shipping: 0, total: 174_899 },
  discountCode: null,
  refunded: 0,
  shipments: [
    {
      id: "s1",
      store: { name: "TechHub", isPlatform: false, logo: null },
      arriveBy: new Date().toISOString(),
      status: "awaiting_payment",
      history: [],
      tracking: null,
      shippingFee: 0,
      paid: 174_899,
      items: [
        {
          title: "JBL Flip 6",
          image: "",
          qty: 2,
          variantLabel: "",
          unitPrice: 87_450,
          product: { id: "p1", slug: "jbl-flip-6" },
        },
      ],
    },
  ],
  paymentUrl: "https://pay.example/o1",
};

let order: OrderDetail;
/** What verify finds; `null`: still waiting. */
let verified: OrderDetail["status"] | null;
let sent: string[];

beforeEach(() => {
  order = { ...ORDER };
  verified = null;
  sent = [];
  router.push.mockClear();
  document.cookie = "csrf_token=t; path=/";
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    const reply = (data: unknown) => Promise.resolve(Response.json({ data }));
    if (init.method === "POST") sent.push(url);
    if (url.endsWith("/payment/verify")) {
      if (verified) order = { ...order, status: verified };
      return reply({ order });
    }
    if (url.endsWith("/cancel")) {
      order = { ...order, status: "cancelled", paymentUrl: undefined };
      return reply({ order });
    }
    return reply({ order });
  });
});

function load(searchParams: string) {
  render(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <QueryClientProvider client={makeQueryClient()}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <ResultView />
        </NextIntlClientProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  return userEvent.setup();
}

it("shows a paid order with its receipt", async () => {
  order = { ...order, status: "paid", paymentMethod: "wallet" };
  load("?order=o1");
  expect(
    await screen.findByRole("heading", {
      name: "Thanks, your order is placed",
    }),
  ).toBeVisible();
  expect(screen.getByText("VD-26-000042")).toBeVisible();
  expect(screen.getByText("Home · 60 Meter St")).toBeVisible();
  expect(screen.getByText("Shipment 1 · TechHub")).toBeVisible();
  expect(
    screen.getByRole("img", { name: "JBL Flip 6, quantity 2" }),
  ).toBeVisible();
  expect(sent).toEqual([]);
});

it("confirms a card payment, then shows it paid by itself", async () => {
  load("?order=o1&redirect_status=succeeded");
  expect(
    await screen.findByRole("heading", { name: "Confirming your payment" }),
  ).toBeVisible();
  verified = "paid";
  expect(
    await screen.findByRole(
      "heading",
      { name: "Thanks, your order is placed" },
      { timeout: 4000 },
    ),
  ).toBeVisible();
});

it("offers to pay again after a declined card, or to cancel", async () => {
  const user = load("?order=o1&redirect_status=failed");
  expect(
    await screen.findByRole("heading", {
      name: "Your payment didn't go through",
    }),
  ).toBeVisible();
  expect(screen.getByRole("timer")).toHaveTextContent(/held for 1[23]:\d\d/);
  // The page's word alone isn't asked about.
  expect(sent).toEqual([]);

  await user.click(screen.getByRole("button", { name: "Cancel this order" }));
  expect(
    await screen.findByRole("heading", { name: "Order cancelled" }),
  ).toBeVisible();
  expect(sent).toEqual(["/api/v1/orders/o1/cancel"]);
  expect(screen.getByRole("link", { name: "Back to cart" })).toHaveAttribute(
    "href",
    "/cart",
  );
});

it("changes the payment method by letting this order go", async () => {
  const user = load("?order=o1&redirect_status=failed");
  await user.click(
    await screen.findByRole("button", { name: "Change payment method" }),
  );
  await vi.waitFor(() =>
    expect(router.push).toHaveBeenCalledWith("/checkout?step=payment"),
  );
});

it("says when the time ran out", async () => {
  order = { ...order, status: "expired" };
  load("?order=o1");
  expect(
    await screen.findByRole("heading", { name: "Payment time ran out" }),
  ).toBeVisible();
  expect(screen.getByText(/wasn't paid within 15 minutes/)).toBeVisible();
});

it("refreshes the cart once paid, and lets the same items make a new order", async () => {
  sessionStorage.setItem("checkout", JSON.stringify({ body: "{}", key: "k" }));
  order = { ...order, status: "paid" };
  const client = makeQueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <NuqsTestingAdapter searchParams="?order=o1">
      <QueryClientProvider client={client}>
        <NextIntlClientProvider locale="en" messages={messages}>
          <ResultView />
        </NextIntlClientProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  await screen.findByRole("heading", { name: "Thanks, your order is placed" });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["cart"] });
  expect(sessionStorage.getItem("checkout")).toBeNull();
});

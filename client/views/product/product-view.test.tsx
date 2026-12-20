import { QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type {
  PricePoint,
  ProductDetail,
  ProductOffer,
} from "~/modules/products/types";

import { ProductView } from "./product-view";

vi.mock("~/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({}),
  usePathname: () => "/p/1/phone",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/widgets/search/search-box", () => ({ SearchBox: () => null }));
// They have their own tests.
vi.mock("~/widgets/product-page/reviews", () => ({ Reviews: () => null }));
vi.mock("~/widgets/product-page/questions", () => ({ Questions: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const offer = (
  id: string,
  price: number,
  stock: number,
  more: Partial<ProductOffer> = {},
): ProductOffer => ({
  id,
  price,
  stock,
  oldPrice: null,
  discountPct: 0,
  saleEndsAt: null,
  flashDeal: false,
  soldPct: null,
  warrantyMonths: 12,
  shipsInDays: 2,
  note: null,
  store: {
    slug: id,
    name: `Store ${id}`,
    isPlatform: false,
    logo: null,
    rating: { avg: 4.6, count: 3 },
    salesCount: 10,
    returnDays: 14,
  },
  ...more,
});
const option = (value: string) => ({ value, label: value, hex: null });
const PRODUCT: ProductDetail = {
  id: "0123456789abcdef01234567",
  slug: "phone",
  title: "Phone",
  titleEn: "Phone",
  description: "",
  images: ["/a.webp", "/b.webp"],
  brand: { slug: "acme", name: "Acme" },
  categories: [{ slug: "phones", name: "Phones" }],
  rating: { avg: 4.5, count: 2 },
  questionCount: 0,
  reviewSummary: null,
  axes: [
    {
      key: "storage",
      name: "Storage",
      type: "select",
      options: [option("128 GB"), option("256 GB"), option("512 GB")],
    },
  ],
  variants: [
    {
      id: "v128",
      attrs: { storage: "128 GB" },
      image: null,
      offers: [offer("a", 50_000, 9), offer("b", 51_000, 2)],
    },
    {
      id: "v256",
      attrs: { storage: "256 GB" },
      image: null,
      offers: [offer("c", 70_000, 5)],
    },
    { id: "v512", attrs: { storage: "512 GB" }, image: null, offers: [] },
  ],
  specGroups: [],
  nextSaleEnd: null,
};

/** What the price history answers with. */
let points: PricePoint[] = [];
const fetched = vi.fn<typeof fetch>((input) =>
  Promise.resolve(
    String(input).includes("/price-history")
      ? Response.json({ data: { points } })
      : new Response(null, { status: 204 }),
  ),
);
const calls = (path: RegExp) =>
  fetched.mock.calls.filter(([input]) => path.test(String(input)));
const url = vi.fn<(event: UrlUpdateEvent) => void>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetched);
  // The gallery's slider watches its slides; jsdom can't.
  const Observer = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  points = [];
  fetched.mockClear();
  url.mockClear();
  document.cookie = "csrf_token=; max-age=0; path=/";
});

const show = (product = PRODUCT, searchParams = "") =>
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <NuqsTestingAdapter
        searchParams={searchParams}
        onUrlUpdate={url}
        hasMemory
      >
        <NextIntlClientProvider locale="en" messages={messages}>
          <ProductView product={product} similar={[]} />
        </NextIntlClientProvider>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
const box = () => screen.getByRole("complementary", { name: "Seller" });
const lastUrl = () => url.mock.lastCall?.[0].queryString;

it("a variant changes the price and the URL, never the title", async () => {
  show();
  expect(box()).toHaveTextContent("50000");
  expect(box()).toHaveTextContent("In stock");
  await userEvent.click(screen.getByRole("radio", { name: "256 GB" }));
  expect(box()).toHaveTextContent("70000");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Phone");
  await waitFor(() => expect(lastUrl()).toBe("?variant=v256"));
  expect(screen.getByRole("radio", { name: "512 GB" })).toBeDisabled();
});

it("a seller moves to the buy box and the URL", async () => {
  show();
  await userEvent.click(screen.getByRole("radio", { name: /Store b/ }));
  expect(box()).toHaveTextContent("Store b");
  expect(box()).toHaveTextContent("51000");
  expect(box()).toHaveTextContent("Only 2 left");
  await waitFor(() => expect(lastUrl()).toBe("?variant=v128&offer=b"));
});

it("opens with the seller of the URL", () => {
  show(PRODUCT, "?variant=v128&offer=b");
  expect(box()).toHaveTextContent("Store b");
});

it("a product nobody has says so, without sellers", () => {
  show({
    ...PRODUCT,
    variants: PRODUCT.variants.map((v) => ({ ...v, offers: [] })),
  });
  expect(box()).toHaveTextContent("Out of stock");
  expect(screen.queryByRole("heading", { name: /Sellers/ })).toBeNull();
});

it("counts everyone's view, and records signed-in people's visit", async () => {
  show();
  await waitFor(() => expect(calls(/\/views$/)).toHaveLength(1));
  expect(calls(/\/visits$/)).toHaveLength(0);
  cleanup();
  document.cookie = "csrf_token=t; path=/";
  show();
  await waitFor(() => expect(calls(/\/visits$/)).toHaveLength(1));
  const [, init] = calls(/\/visits$/)[0]!;
  expect(init).toMatchObject({
    method: "POST",
    body: JSON.stringify({ productId: PRODUCT.id }),
  });
});

it("the price history names its lowest day and follows the arrow keys", async () => {
  points = [
    { day: "2026-11-01", price: 60_000 },
    { day: "2026-12-01", price: 45_000 },
    { day: "2026-12-20", price: 50_000 },
  ];
  show();
  const chart = await screen.findByRole("slider");
  const lowest = screen.getByText("Lowest").parentElement!;
  expect(lowest).toHaveTextContent("45000Dec 1");
  expect(chart).toHaveAttribute("aria-valuetext", "Today: $500.00");
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  expect(chart).toHaveAttribute("aria-valuetext", "Dec 1: $450.00");
  fireEvent.blur(chart);
  expect(chart).toHaveAttribute("aria-valuetext", "Today: $500.00");
  await userEvent.click(screen.getByRole("button", { name: "30 days" }));
  expect(calls(/days=30$/).length).toBeGreaterThan(0);
});

it("a price history of one day says so", async () => {
  points = [{ day: "2026-12-20", price: 50_000 }];
  show();
  expect(await screen.findByText("No price changes yet")).toBeVisible();
  expect(screen.queryByRole("slider")).toBeNull();
});

it("lists every spec under its group", () => {
  show({
    ...PRODUCT,
    specGroups: [
      {
        name: "Battery",
        specs: [
          {
            key: "battery",
            name: "Capacity",
            type: "number",
            value: 5000,
            unit: "mAh",
          },
        ],
      },
    ],
  });
  const table = within(screen.getByRole("table"));
  expect(table.getByRole("columnheader", { name: "Battery" })).toBeVisible();
  expect(table.getByRole("row", { name: "Capacity 5000 mAh" })).toBeVisible();
});

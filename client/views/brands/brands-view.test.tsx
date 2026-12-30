import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { Brand } from "~/modules/brands/types";

import { BrandsView } from "./brands-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));
// The numbers count up when the page opens; here they are just there.
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const kind = (slug: string, shortName: string) => ({
  slug,
  name: slug,
  shortName,
  icon: null,
  productCount: 1,
});
const brand = (
  name: string,
  department: string,
  categories: Brand["categories"],
): Brand => ({
  slug: name.toLowerCase(),
  name,
  logo: null,
  letter: name[0]!,
  productCount: 5,
  storeCount: 1,
  topImages: [],
  hasDeals: name === "Apple",
  departments: [{ slug: department.toLowerCase(), name: department }],
  categories,
});
const BRANDS = [
  brand("Apple", "Electronics", [kind("phones", "Phones")]),
  brand("Bose", "Electronics", [kind("headphones", "Headphones")]),
  brand("Nike", "Fashion", [
    kind("mens-shoes", "Shoes"),
    kind("womens-shoes", "Shoes"),
    kind("mens-clothing", "Clothing"),
  ]),
];

async function show(search = "") {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        Response.json({ data: { brands: BRANDS, top: ["nike"] } }),
      ),
    ),
  );
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NuqsTestingAdapter searchParams={search} hasMemory>
        <QueryClientProvider client={makeQueryClient()}>
          <BrandsView />
        </QueryClientProvider>
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
  await screen.findByRole("heading", { name: "All brands" });
}
const all = () => within(screen.getByRole("region", { name: "All brands" }));
const links = () =>
  all()
    .queryAllByRole("link")
    .map((a) => a.getAttribute("href"))
    .filter((href) => href?.startsWith("/"));
const letters = () =>
  within(screen.getByRole("navigation", { name: "Jump to letter" }))
    .getAllByRole("link")
    .map((a) => a.textContent);

it("lists the brands by letter, and what the top ones sell", async () => {
  await show();
  expect(letters()).toEqual(["A", "B", "N"]);
  expect(links()).toEqual(["/brands/apple", "/brands/bose", "/brands/nike"]);
  expect(all().getAllByText("On sale")).toHaveLength(1);
  const top = within(screen.getByRole("region", { name: "Top brands" }));
  expect(top.getByRole("link")).toHaveTextContent(
    "NikeShoes, Clothing5 products · 1 storeShop",
  );
});

it("filters by category and by name, and starts over", async () => {
  const user = userEvent.setup();
  await show("?category=electronics");
  expect(links()).toEqual(["/brands/apple", "/brands/bose"]);
  expect(all().getByRole("status")).toHaveTextContent(
    "2 brands in Electronics",
  );
  await user.type(screen.getByRole("searchbox"), "nik");
  expect(await screen.findByText("No brands match")).toBeVisible();
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Top brands" })).toBeNull(),
  );
  await user.click(screen.getByRole("button", { name: "Show all brands" }));
  expect(links()).toHaveLength(3);
  expect(screen.getByRole("searchbox")).toHaveValue("");
});

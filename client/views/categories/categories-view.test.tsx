import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { TREE } from "~/modules/categories/fixture";

import { CategoriesView } from "./categories-view";

vi.mock("~/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("~/widgets/site-header/search-form", () => ({
  SearchForm: () => null,
}));

// jsdom can't tell what is in view, which starts the counting numbers.
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

function show(search = "") {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json({ data: TREE }))),
  );
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NuqsTestingAdapter searchParams={search} hasMemory>
        <QueryClientProvider client={makeQueryClient()}>
          <CategoriesView />
        </QueryClientProvider>
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}

it("groups the subcategories and switches with the rail", async () => {
  const user = userEvent.setup();
  show();
  await screen.findByRole("tab", { name: "Electronics", selected: true });
  expect(screen.getByRole("heading", { name: "Phones" })).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "More in Electronics" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: /^Laptops/ })).toHaveAttribute(
    "href",
    "/categories/laptops",
  );
  expect(screen.getByRole("link", { name: /Flash deals/ })).toHaveAttribute(
    "href",
    "/deals",
  );

  const photo = (name: RegExp) =>
    screen.getByRole("link", { name }).querySelector("img");
  expect(photo(/^Laptops/)).not.toBeNull();
  // No photo: its icon.
  expect(photo(/^Cases/)).toBeNull();

  await user.click(screen.getByRole("tab", { name: "Books" }));
  await screen.findByRole("link", { name: /^Fiction/ });
  // Once the old content has faded out.
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: /Flash deals/ })).toBeNull(),
  );
});

it("opens the category of the URL", async () => {
  show("?category=books");
  await screen.findByRole("tab", { name: "Books", selected: true });
});

it("shows every category on one page on wider screens", async () => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: query.includes("min-width"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );
  const scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  const user = userEvent.setup();
  show();
  const electronics = within(
    await screen.findByRole("region", { name: "Electronics" }),
  );
  expect(screen.queryByRole("tab")).toBeNull();
  for (const [name, href] of [
    [/^All 3 products/, "/categories/electronics"],
    [/^See all: Phones/, "/categories/phones"],
    [/^Cases/, "/categories/cases"],
    [/^Laptops/, "/categories/laptops"],
    ["Up to 35% off", "/deals"],
    ["Apple", "/brands/apple"],
  ] as const) {
    expect(electronics.getByRole("link", { name })).toHaveAttribute(
      "href",
      href,
    );
  }
  const books = screen.getByRole("region", { name: "Books" });
  // No sale and no brands: nothing in their place.
  expect(within(books).queryByRole("link", { name: /off/ })).toBeNull();
  expect(within(books).queryByText("Top brands")).toBeNull();

  const row = screen.getByRole("button", { name: /^Books/ });
  expect(row).not.toHaveAttribute("aria-current");
  await user.click(row);
  expect(row).toHaveAttribute("aria-current", "true");
  expect(scrollIntoView.mock.contexts).toEqual([books]);
  expect(books).toHaveFocus();
});

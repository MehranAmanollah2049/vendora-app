import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { TREE } from "~/modules/categories/fixture";

import { CategoriesView } from "./categories-view";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => router,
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

it("is for phones: wider screens get the product list", () => {
  show();
  expect(router.replace).not.toHaveBeenCalled();
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: query.includes("min-width"),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );
  show();
  expect(router.replace).toHaveBeenCalledWith("/products");
});

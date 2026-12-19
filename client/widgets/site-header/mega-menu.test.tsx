import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { TREE } from "~/modules/categories/fixture";

import { MegaMenu } from "./mega-menu";

vi.mock("~/i18n/navigation", () => ({
  Link: ({ href, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...props}
    />
  ),
}));

function show(answer: () => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(answer())),
  );
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider client={makeQueryClient()}>
        <MegaMenu />
        <button>Elsewhere</button>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return screen.getByRole("button", { name: "Categories" });
}
const tree = () => Response.json({ data: TREE });
const href = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href");

it("opens from the keyboard, and the arrow keys change the category", async () => {
  const user = userEvent.setup();
  const button = show(tree);
  button.focus();
  await user.keyboard("{Enter}");
  expect(button).toHaveAttribute("aria-expanded", "true");
  await screen.findByRole("tab", { name: "Electronics", selected: true });
  expect(href("All products in Electronics")).toBe("/categories/electronics");
  expect(href("Phones")).toBe("/categories/phones");
  expect(href("Cases")).toBe("/categories/cases");
  expect(href("Laptops")).toBe("/categories/laptops");
  expect(href("Apple")).toBe("/brands/apple");

  await user.tab();
  await user.keyboard("{ArrowDown}");
  await screen.findByRole("link", { name: "Fiction" });
  expect(screen.queryByText("Top brands in Books")).toBeNull();

  await user.keyboard("{Escape}");
  expect(button).toHaveAttribute("aria-expanded", "false");
  expect(button).toHaveFocus();
});

it("opens on hover, and the click that follows keeps it open", async () => {
  const user = userEvent.setup();
  const button = show(tree);
  await user.hover(button);
  await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "true"));
  await user.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");

  await user.click(screen.getByRole("button", { name: "Elsewhere" }));
  expect(button).toHaveAttribute("aria-expanded", "false");
});

it("closes when a link is followed", async () => {
  const user = userEvent.setup();
  const button = show(tree);
  await user.click(button);
  await user.click(await screen.findByRole("link", { name: "Cases" }));
  expect(button).toHaveAttribute("aria-expanded", "false");
});

it("offers a retry when the categories don't load", async () => {
  const user = userEvent.setup();
  let ok = false;
  const button = show(() =>
    ok
      ? tree()
      : Response.json(
          { error: { code: "NOT_FOUND", message: "x" } },
          { status: 404 },
        ),
  );
  await user.click(button);
  const retry = await screen.findByRole("button", { name: "Try again" });
  ok = true;
  await user.click(retry);
  await screen.findByRole("tab", { name: "Electronics" });
});

it("closes when the mouse rests anywhere outside, the header too", async () => {
  const user = userEvent.setup();
  const button = show(tree);
  await user.hover(button);
  await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "true"));
  await user.hover(screen.getByRole("button", { name: "Elsewhere" }));
  await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "false"));
});

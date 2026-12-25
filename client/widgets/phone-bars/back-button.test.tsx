import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import en from "~/messages/en.json";

import { BackButton } from "./back-button";

const follow = vi.hoisted(() => vi.fn<(href: string) => void>());
vi.mock("~/i18n/navigation", () => ({
  Link: ({ href, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) follow(href!);
        event.preventDefault();
      }}
      {...props}
    />
  ),
}));

const go = vi.spyOn(window.history, "go").mockImplementation(() => {});

beforeEach(() => {
  go.mockClear();
  follow.mockClear();
});

/** Taps it on `path`, after `before`. */
async function tap(
  before: string[],
  path = "/brands/nike",
  to?: (path: string) => boolean,
) {
  window.history.replaceState(null, "", path);
  const entries = [...before, path].map((url) => ({
    url: window.location.origin + url,
  }));
  vi.stubGlobal("navigation", {
    entries: () => entries,
    currentEntry: { index: before.length },
  });
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <BackButton href="/brands" to={to} />
    </NextIntlClientProvider>,
  );
  await userEvent.click(screen.getByRole("link", { name: "Back" }));
}

it("goes to the page the visitor came from", async () => {
  await tap(["/", "/products?q=nike"]);
  expect(go).toHaveBeenCalledExactlyOnceWith(-1);
  expect(follow).not.toHaveBeenCalled();
});

it.each([
  ["opened directly", []],
  ["after signing in", ["/products", "/fa/login?returnTo=%2Fbrands%2Fnike"]],
])("goes to the page above: %s", async (_, before) => {
  await tap(before);
  expect(follow).toHaveBeenCalledExactlyOnceWith("/brands");
  expect(go).not.toHaveBeenCalled();
});

it("goes back between the sign-in pages", async () => {
  await tap(["/login"], "/forgot-password");
  expect(go).toHaveBeenCalledExactlyOnceWith(-1);
});

it("goes back past the pages `to` skips", async () => {
  const notProduct = (path: string) => !path.startsWith("/p/");
  await tap(["/fa/products?q=nike", "/fa/p/1/a"], "/fa/p/2/b", notProduct);
  expect(go).toHaveBeenCalledExactlyOnceWith(-2);
});

it("goes to `href` when no earlier page fits", async () => {
  await tap(["/checkout?step=payment"], "/checkout", (p) => p === "/cart");
  expect(follow).toHaveBeenCalledExactlyOnceWith("/brands");
  expect(go).not.toHaveBeenCalled();
});

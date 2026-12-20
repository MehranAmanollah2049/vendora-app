import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import en from "~/messages/en.json";

import { BackButton } from "./back-button";

const back = vi.hoisted(() => vi.fn<() => void>());
const follow = vi.hoisted(() => vi.fn<(href: string) => void>());
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back }),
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

beforeEach(() => {
  back.mockClear();
  follow.mockClear();
});

/** Taps it on `path`, after `before`. */
async function tap(before: string[], path = "/brands/nike") {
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
      <BackButton href="/brands" />
    </NextIntlClientProvider>,
  );
  await userEvent.click(screen.getByRole("link", { name: "Back" }));
}

it("goes to the page the visitor came from", async () => {
  await tap(["/", "/products?q=nike"]);
  expect(back).toHaveBeenCalledOnce();
  expect(follow).not.toHaveBeenCalled();
});

it.each([
  ["opened directly", []],
  ["after signing in", ["/products", "/fa/login?returnTo=%2Fbrands%2Fnike"]],
])("goes to the page above: %s", async (_, before) => {
  await tap(before);
  expect(follow).toHaveBeenCalledExactlyOnceWith("/brands");
  expect(back).not.toHaveBeenCalled();
});

it("goes back between the sign-in pages", async () => {
  await tap(["/login"], "/forgot-password");
  expect(back).toHaveBeenCalledOnce();
});

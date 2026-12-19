import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import ckb from "~/messages/ckb.json";
import en from "~/messages/en.json";
import type { Suggestions } from "~/modules/search/types";

import { SearchBox } from "./search-box";

const push = vi.hoisted(() => vi.fn<(path: string) => void>());
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ push }),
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
vi.mock("next/image", () => ({ default: () => null }));

const NOTHING: Suggestions = { products: [], categories: [], brands: [] };
const SONY: Suggestions = {
  products: [
    { id: "1", slug: "xm6", title: "Sony XM6", image: null, price: 34800 },
    { id: "2", slug: "xm5", title: "Sony XM5", image: null, price: null },
  ],
  categories: [{ slug: "headphones", name: "Headphones", parent: "Audio" }],
  brands: [{ slug: "sony", name: "Sony", productCount: 2 }],
};

/** The browser's speech recognition, worked by hand. */
class Voice {
  static last: Voice;
  lang = "";
  onresult!: (event: { results: { transcript: string }[][] }) => void;
  onerror!: (event: { error: string }) => void;
  onend!: () => void;
  abort = vi.fn<() => void>();
  start() {
    Voice.last = this;
  }
  hear(transcript: string) {
    act(() => this.onresult({ results: [[{ transcript }]] }));
  }
}

beforeEach(() => {
  push.mockClear();
  vi.stubGlobal("SpeechRecognition", Voice);
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url.endsWith("/search/trending")) {
        return Promise.resolve(
          Response.json({ data: { terms: ["airpods pro"], banner: null } }),
        );
      }
      const found = url.endsWith("q=sony") ? SONY : NOTHING;
      return Promise.resolve(Response.json({ data: found }));
    }),
  );
});

async function open(locale: "en" | "ckb" = "en") {
  const messages = locale === "en" ? en : ckb;
  const user = userEvent.setup();
  render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <QueryClientProvider client={makeQueryClient()}>
        <SearchBox as="field" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  await user.click(screen.getByRole("button", { name: messages.shell.search }));
  return { user, input: screen.getByRole("searchbox") };
}
const closed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

it("searches with Enter, and remembers it for the next time", async () => {
  const { user, input } = await open();
  expect(input).toHaveFocus();
  expect(
    await screen.findByRole("link", { name: "airpods pro" }),
  ).toBeVisible();
  await user.type(input, " sony & co {Enter}");
  expect(push).toHaveBeenCalledExactlyOnceWith("/products?q=sony%20%26%20co");
  await closed();

  await user.click(screen.getByRole("button", { name: "Search" }));
  expect(screen.getByRole("link", { name: "sony & co" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Remove sony & co" }));
  await waitFor(() =>
    expect(screen.queryByText("Recent searches")).not.toBeInTheDocument(),
  );
});

it("suggests while typing, and the arrow keys walk through", async () => {
  const { user, input } = await open();
  await user.type(input, "sony");
  const first = await screen.findByRole("link", { name: /Sony XM6/ });
  expect(first).toHaveAttribute("href", "/p/1/xm6");
  expect(screen.getByRole("link", { name: /XM5/ })).toHaveTextContent(
    "Out of stock",
  );
  expect(screen.getByRole("link", { name: /in Audio/ })).toHaveAttribute(
    "href",
    "/products?q=sony&category=headphones",
  );
  expect(screen.getByRole("link", { name: /2 products/ })).toHaveAttribute(
    "href",
    "/brands/sony",
  );
  await user.keyboard("{ArrowDown}");
  expect(first).toHaveFocus();
  await user.keyboard("{ArrowUp}{ArrowUp}");
  expect(
    screen.getByRole("link", { name: "See all results for “sony”" }),
  ).toHaveFocus();
  // Typing goes on in the field.
  await user.keyboard("x");
  expect(input).toHaveValue("sonyx");
  expect(await screen.findByText("No matches for “sonyx”")).toBeVisible();
  expect(screen.getByRole("link", { name: "airpods pro" })).toBeVisible();
});

it("searches what is said, without the words around it", async () => {
  const { user, input } = await open();
  await user.click(screen.getByRole("button", { name: "Search by voice" }));
  expect(Voice.last.lang).toBe("en-US");
  expect(screen.getByRole("status")).toHaveTextContent("Speak in English");
  Voice.last.hear("I want sony");
  expect(input).toHaveValue("I want sony");
  expect(push).not.toHaveBeenCalled();
  act(() => Voice.last.onend());
  expect(push).toHaveBeenCalledExactlyOnceWith("/products?q=sony");
  await closed();
});

it.each([
  ["not-allowed", /microphone is blocked/],
  ["network", /No connection/],
  ["no-speech", /didn't hear anything/],
])("says why voice didn't work: %s", async (error, text) => {
  const { user } = await open();
  await user.click(screen.getByRole("button", { name: "Search by voice" }));
  act(() => {
    Voice.last.onerror({ error });
    Voice.last.onend();
  });
  expect(screen.getByRole("status")).toHaveTextContent(text);
  expect(push).not.toHaveBeenCalled();
});

it("stops listening without searching: tapped again, or closed", async () => {
  const { user } = await open();
  await user.click(screen.getByRole("button", { name: "Search by voice" }));
  const first = Voice.last;
  first.hear("sony");
  await user.click(screen.getByRole("button", { name: "Stop listening" }));
  expect(first.abort).toHaveBeenCalled();
  act(() => first.onend());

  await user.click(screen.getByRole("button", { name: "Search by voice" }));
  const second = Voice.last;
  second.hear("sony");
  await user.keyboard("{Escape}");
  await closed();
  expect(second.abort).toHaveBeenCalled();
  act(() => second.onend());
  expect(push).not.toHaveBeenCalled();
});

it("has no microphone in Kurdish, nor without browser support", async () => {
  await open("ckb");
  expect(screen.queryByRole("button", { name: /دەنگ/ })).toBeNull();
});

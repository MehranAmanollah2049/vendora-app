import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import ckb from "~/messages/ckb.json";
import en from "~/messages/en.json";
import { canRecord, recordVoice } from "~/modules/search/record-voice";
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
vi.mock("~/modules/search/record-voice", () => ({
  canRecord: vi.fn<() => boolean>(),
  recordVoice: vi.fn<typeof recordVoice>(),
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

async function open(locale: "en" | "ckb" = "en", full = false) {
  const messages = locale === "en" ? en : ckb;
  const user = userEvent.setup();
  render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <QueryClientProvider client={makeQueryClient()}>
        <SearchBox as="field" full={full} />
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

  // The text stays in the field; opening picks it all, to type over.
  expect(screen.getByText("sony & co")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Search" }));
  expect(screen.getByRole("searchbox")).toHaveValue("sony & co");
  await user.keyboard("{Delete}");
  expect(screen.getByRole("link", { name: "sony & co" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Remove sony & co" }));
  await waitFor(() =>
    expect(screen.queryByText("Recent searches")).not.toBeInTheDocument(),
  );
});

it("keeps the text on a phone when closed, until its × is tapped", async () => {
  const { user, input } = await open("en", true);
  await user.type(input, "sony");
  await user.click(screen.getByRole("button", { name: "Back" }));
  await closed();
  expect(screen.getByText("sony")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Clear" }));
  expect(screen.getByText("Search in Vendora")).toBeVisible();
  expect(push).not.toHaveBeenCalled();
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

it("shows a skeleton until there is something to show", async () => {
  const { user, input } = await open();
  const skeletons = () => document.querySelectorAll("[data-slot=skeleton]");
  await screen.findByRole("link", { name: "airpods pro" });
  expect(skeletons()).toHaveLength(0);
  await user.type(input, "xq");
  expect(skeletons()).not.toHaveLength(0);
  await screen.findByText("No matches for “xq”");
  expect(skeletons()).toHaveLength(0);
  // Another word: the old answer says nothing about it.
  await user.clear(input);
  await user.type(input, "sony");
  expect(skeletons()).not.toHaveLength(0);
  await screen.findByRole("link", { name: /Sony XM6/ });
  expect(skeletons()).toHaveLength(0);
});

describe("in Kurdish", () => {
  let hear: (sound: Blob | null) => void;
  const drop = vi.fn<() => void>();
  beforeEach(() => {
    drop.mockClear();
    vi.mocked(canRecord).mockReturnValue(true);
    vi.mocked(recordVoice).mockImplementation((onDone) => {
      hear = onDone;
      return drop;
    });
  });
  const speak = async () => {
    const { user } = await open("ckb");
    await user.click(
      screen.getByRole("button", { name: ckb.search.voice.start }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      ckb.search.voice.listening,
    );
    return user;
  };
  const answer = (response: Response) => {
    document.cookie = "csrf_token=t";
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(response)),
    );
    act(() => hear(new Blob(["sound"], { type: "audio/webm" })));
    expect(screen.getByRole("status")).toHaveTextContent(
      ckb.search.voice.working,
    );
  };

  it("searches what the server wrote down", async () => {
    await speak();
    answer(Response.json({ data: { text: "iPhone دەمەوێت" } }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledExactlyOnceWith("/products?q=iphone"),
    );
  });

  it("says when it is busy, or nothing was said", async () => {
    const user = await speak();
    answer(Response.json({ error: {} }, { status: 503 }));
    const status = screen.getByRole("status");
    await waitFor(() =>
      expect(status).toHaveTextContent(ckb.search.voice.busy),
    );
    await user.click(
      screen.getByRole("button", { name: ckb.search.voice.start }),
    );
    act(() => hear(null));
    expect(status).toHaveTextContent(ckb.search.voice.silent);
    expect(push).not.toHaveBeenCalled();
  });

  it("drops the recording when closed", async () => {
    const user = await speak();
    await user.keyboard("{Escape}");
    await closed();
    expect(drop).toHaveBeenCalled();
  });

  it("has no microphone where the browser can't record", async () => {
    vi.mocked(canRecord).mockReturnValue(false);
    await open("ckb");
    expect(
      screen.queryByRole("button", { name: ckb.search.voice.start }),
    ).toBeNull();
  });
});

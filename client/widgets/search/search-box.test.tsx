import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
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
  onstart!: () => void;
  onspeechstart!: () => void;
  onerror!: (event: { error: string }) => void;
  onend!: () => void;
  stop = vi.fn<() => void>();
  abort = vi.fn<() => void>();
  start() {
    Voice.last = this;
    this.onstart();
  }
  hear(...guesses: string[]) {
    const result = guesses.map((transcript) => ({ transcript }));
    act(() => this.onresult({ results: [result] }));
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
      if (url.includes("/search/heard?")) {
        // The server knows only Sony.
        const text = /sony|sunny/.test(url) ? "sony" : null;
        return Promise.resolve(Response.json({ data: { text } }));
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
/** Presses the microphone, and lets go of it. */
const hold = (user: UserEvent, name = "Hold to search by voice") =>
  user.pointer({
    keys: "[MouseLeft>]",
    target: screen.getByRole("button", { name }),
  });
const letGo = (user: UserEvent) => user.pointer({ keys: "[/MouseLeft]" });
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

it("types what is said while held, and searches when let go", async () => {
  const { user, input } = await open();
  const status = screen.getByRole("status");
  await hold(user);
  expect(Voice.last.lang).toBe("en-US");
  expect(status).toHaveTextContent("Speak now, in English");
  act(() => Voice.last.onspeechstart());
  expect(status).toHaveTextContent("Listening");
  Voice.last.hear("I want");
  expect(input).toHaveValue("I want");
  Voice.last.hear("I want sunny", "I want sony");
  expect(input).toHaveValue("I want sunny");
  // Half a sentence isn't looked up.
  expect(screen.getByText("Trending searches")).toBeVisible();
  expect(push).not.toHaveBeenCalled();

  await letGo(user);
  expect(Voice.last.stop).toHaveBeenCalled();
  expect(status).toHaveTextContent("Finding");
  act(() => Voice.last.onend());
  await waitFor(() =>
    expect(push).toHaveBeenCalledExactlyOnceWith("/products?q=sony"),
  );
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/heard\?q=sunny&q=sony$/),
    expect.anything(),
  );
  await closed();
});

it("goes on through pauses while held, and once for what Android repeats", async () => {
  const now = vi.spyOn(performance, "now");
  const { user, input } = await open();
  await hold(user);
  const first = Voice.last;
  first.hear("blue");
  now.mockReturnValue(performance.now() + 5000);
  act(() => first.onend());
  expect(Voice.last).not.toBe(first);
  act(() =>
    Voice.last.onresult({
      results: [[{ transcript: "sony" }], [{ transcript: "sony xm6" }]],
    }),
  );
  expect(input).toHaveValue("blue sony xm6");
  now.mockRestore();
  await user.keyboard("{Escape}");
});

it("opens and listens when the closed field's microphone is held", async () => {
  const { user } = await open();
  await user.keyboard("{Escape}");
  await closed();
  await hold(user);
  expect(screen.getByRole("dialog")).toBeVisible();
  // No keyboard comes up on a phone.
  expect(screen.getByRole("searchbox")).not.toHaveFocus();
  Voice.last.hear("sony");
  expect(screen.getByRole("searchbox")).toHaveValue("sony");
  await letGo(user);
  act(() => Voice.last.onend());
  await waitFor(() =>
    expect(push).toHaveBeenCalledExactlyOnceWith("/products?q=sony"),
  );
});

// Keys go to the button itself: the panel's opening focus, landing late on a
// slow runner, took the key-up to the field.
it("works with the keyboard", async () => {
  await open();
  const button = screen.getByRole("button", {
    name: "Hold to search by voice",
  });
  fireEvent.keyDown(button, { key: "Enter" });
  fireEvent.keyDown(button, { key: "Enter", repeat: true });
  fireEvent.keyDown(button, { key: "Enter", repeat: true });
  const held = Voice.last;
  held.hear("sony");
  fireEvent.keyUp(button, { key: "Enter" });
  expect(Voice.last).toBe(held);
  expect(held.stop).toHaveBeenCalled();
});

// Apart from the keyboard case: its search, finishing late on a slow
// runner, ended the session these clicks start.
it("works with a screen reader's click", async () => {
  await open();
  const button = screen.getByRole("button", {
    name: "Hold to search by voice",
  });
  fireEvent.click(button);
  Voice.last.hear("sony");
  expect(Voice.last.stop).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(Voice.last.stop).toHaveBeenCalled();
});

it("says to hold the button when it is only tapped", async () => {
  const { user } = await open();
  await hold(user);
  await letGo(user);
  expect(screen.getByRole("status")).toHaveTextContent(/^Hold the button/);
  expect(Voice.last.abort).toHaveBeenCalled();
});

it.each([
  ["not-allowed", /microphone is blocked/],
  ["network", /No connection/],
])("says why voice didn't work: %s", async (error, text) => {
  const { user } = await open();
  await hold(user);
  act(() => {
    Voice.last.onerror({ error });
    Voice.last.onend();
  });
  expect(screen.getByRole("status")).toHaveTextContent(text);
  await letGo(user);
  expect(screen.getByRole("status")).toHaveTextContent(text);
  expect(push).not.toHaveBeenCalled();
});

it("says when it heard nothing, no words, or nothing the shop has", async () => {
  const { user, input } = await open();
  const status = screen.getByRole("status");
  const now = vi.spyOn(performance, "now");
  await hold(user);
  now.mockReturnValue(performance.now() + 2000);
  await letGo(user);
  now.mockRestore();
  act(() => {
    Voice.last.onerror({ error: "no-speech" });
    Voice.last.onend();
  });
  expect(status).toHaveTextContent(/didn't hear anything/);

  await hold(user);
  act(() => Voice.last.onspeechstart());
  await letGo(user);
  act(() => Voice.last.onend());
  expect(status).toHaveTextContent(/couldn't make out/);

  await hold(user);
  Voice.last.hear("a pizza please");
  await letGo(user);
  act(() => Voice.last.onend());
  await waitFor(() => expect(status).toHaveTextContent(/don't have anything/));
  expect(input).toHaveValue("pizza");
  expect(push).not.toHaveBeenCalled();
});

it("gives up on a browser that doesn't work", async () => {
  const { user } = await open();
  await hold(user);
  act(() => Voice.last.onend());
  expect(screen.getByRole("status")).toHaveTextContent(/isn't answering/);
});

it("drops what was said when closed", async () => {
  const { user } = await open();
  await hold(user);
  const { last } = Voice;
  last.hear("sony");
  await user.keyboard("{Escape}");
  await closed();
  expect(last.abort).toHaveBeenCalled();
  act(() => last.onend());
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
  let on: Parameters<typeof recordVoice>[0];
  const finish = vi.fn<() => void>();
  const drop = vi.fn<() => void>();
  beforeEach(() => {
    drop.mockClear();
    vi.mocked(canRecord).mockReturnValue(true);
    vi.mocked(recordVoice).mockImplementation((handlers) => {
      on = handlers;
      return { finish, abort: drop };
    });
  });
  const speak = async () => {
    const { user } = await open("ckb");
    await hold(user, ckb.search.voice.start);
    expect(screen.getByRole("status")).toHaveTextContent(
      ckb.search.voice.listening,
    );
    act(() => on.onStart());
    act(() => on.onSpeech());
    expect(screen.getByRole("status")).toHaveTextContent(
      ckb.search.voice.hearing,
    );
    return user;
  };
  const answer = (response: Response) => {
    document.cookie = "csrf_token=t";
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url.includes("/search/heard?")
            ? Response.json({ data: { text: "iphone" } })
            : response.clone(),
        ),
      ),
    );
    act(() => on.onDone(new Blob(["sound"], { type: "audio/webm" })));
    expect(screen.getByRole("status")).toHaveTextContent(
      ckb.search.voice.working,
    );
  };

  it("searches what the server wrote down", async () => {
    const user = await speak();
    await letGo(user);
    expect(finish).toHaveBeenCalled();
    answer(Response.json({ data: { text: "iPhone دەمەوێت" } }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledExactlyOnceWith("/products?q=iphone"),
    );
  });

  it("says when it is busy, or nothing was said", async () => {
    const user = await speak();
    await letGo(user);
    answer(Response.json({ error: {} }, { status: 503 }));
    const status = screen.getByRole("status");
    await waitFor(() =>
      expect(status).toHaveTextContent(ckb.search.voice.busy),
    );
    await hold(user, ckb.search.voice.start);
    act(() => on.onDone(null));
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

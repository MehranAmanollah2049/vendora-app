import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { storyKeys } from "./keys";
import { ApiError } from "~/lib/api-client";

import { storyGone, useLiveStories, useStoreHighlights } from "./queries";

const handlers = new Map<string, (event: string, data: unknown) => void>();
vi.mock("~/modules/realtime/use-channel", () => ({
  useChannel: (
    channel: string | null,
    onEvent: (event: string, data: unknown) => void,
  ) => {
    if (channel) handlers.set(channel, onEvent);
  },
}));

const get = vi.fn();
let session: string | undefined;
vi.mock("~/lib/api-client", () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  ApiError: class extends Error {
    constructor(readonly status: number) {
      super();
    }
  },
  readCookie: () => session,
}));

const wrap = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="en" messages={{}}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };

describe("story rows across sign-out", () => {
  it("keep the old answer while the dropped query asks again", async () => {
    const client = new QueryClient();
    client.setQueryData(storyKeys.highlights("en", "techhub"), ["old"]);
    let answer: (value: string[]) => void = () => {};
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result, rerender } = renderHook(
      () => useStoreHighlights("techhub"),
      { wrapper: wrap(client) },
    );
    // What switchUser does on sign-out; the new user re-renders the page.
    client.removeQueries({ queryKey: storyKeys.all });
    rerender();
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(result.current.data).toEqual(["old"]);
    answer(["new"]);
    await waitFor(() => expect(result.current.data).toEqual(["new"]));
  });

  it("never show another store's", async () => {
    const client = new QueryClient();
    client.setQueryData(storyKeys.highlights("en", "techhub"), ["techhub"]);
    get.mockReturnValue(new Promise(() => {}));
    const { result, rerender } = renderHook(
      ({ slug }) => useStoreHighlights(slug),
      { wrapper: wrap(client), initialProps: { slug: "techhub" } },
    );
    rerender({ slug: "urban" });
    expect(result.current.data).toBeUndefined();
  });
});

describe("own stories", () => {
  it("are asked for alongside the profile in a poster's browser", async () => {
    session = "token";
    localStorage.setItem("vendora:poster", "1");
    get.mockReset();
    get.mockReturnValue(new Promise(() => {}));
    // A fresh module: the store keeps what it read in memory.
    vi.resetModules();
    const { useOwnStories } = await import("./queries");
    renderHook(() => useOwnStories(), { wrapper: wrap(new QueryClient()) });
    await waitFor(() =>
      expect(get.mock.calls.map((c) => c[0])).toContain("/seller/stories"),
    );
    // The profile is still on its way.
    expect(get.mock.calls.map((c) => c[0])).toContain("/me");
  });

  it("wait for the profile in a buyer's browser", async () => {
    session = "token";
    localStorage.setItem("vendora:poster", "0");
    get.mockReset();
    get.mockReturnValue(new Promise(() => {}));
    // A fresh module: the store keeps what it read in memory.
    vi.resetModules();
    const { useOwnStories } = await import("./queries");
    renderHook(() => useOwnStories(), { wrapper: wrap(new QueryClient()) });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(get.mock.calls.map((c) => c[0])).not.toContain("/seller/stories");
  });
});

describe("storyGone", () => {
  it("tells the viewers when a story's request finds it gone", () => {
    const heard = vi.fn();
    window.addEventListener("vendora:story-gone", heard);
    const gone = new (ApiError as unknown as new (status: number) => Error)(
      404,
    );
    const other = new (ApiError as unknown as new (status: number) => Error)(
      500,
    );
    expect(storyGone(other)).toBe(false);
    expect(heard).not.toHaveBeenCalled();
    expect(storyGone(gone)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener("vendora:story-gone", heard);
  });
});

describe("live stories (owner, 2027-01-01)", () => {
  it("puts new counts in place and asks again for what changed", async () => {
    const client = new QueryClient();
    const feed = storyKeys.feed("en");
    const untouched = { id: "b", commentCount: 0 };
    client.setQueryData(feed, [
      { store: {}, stories: [{ id: "a", commentCount: 1 }, untouched] },
    ]);
    client.setQueryData(storyKeys.own("en"), {
      stories: [{ id: "a", commentCount: 1, likeCount: 0, viewCount: 3 }],
    });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useLiveStories(), { wrapper: wrap(client) });
    await waitFor(() => expect(handlers.get("public-stories")).toBeDefined());
    const send = handlers.get("public-stories")!;

    send("story.updated", {
      id: "a",
      likeCount: 2,
      viewCount: 4,
      commentCount: 5,
    });
    const [ring] = client.getQueryData<{ stories: object[] }[]>(feed)!;
    expect(ring!.stories).toEqual([{ id: "a", commentCount: 5 }, untouched]);
    expect(ring!.stories[1]).toBe(untouched);
    expect(client.getQueryData(storyKeys.own("en"))).toEqual({
      stories: [{ id: "a", commentCount: 5, likeCount: 2, viewCount: 4 }],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: storyKeys.comments("a"),
    });

    invalidate.mockClear();
    send("stories.updated", { storeId: "s" });
    expect(invalidate).toHaveBeenCalledTimes(1);
  });
});

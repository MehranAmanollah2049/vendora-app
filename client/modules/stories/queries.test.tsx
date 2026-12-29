import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { storyKeys } from "./keys";
import { useStoreHighlights } from "./queries";

const get = vi.fn();
vi.mock("~/lib/api-client", () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  readCookie: () => undefined,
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

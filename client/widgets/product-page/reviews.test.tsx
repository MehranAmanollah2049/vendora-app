import { QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { ProductDetail } from "~/modules/products/types";
import type { OwnReviews, ProductReview } from "~/modules/reviews/types";

import { Reviews } from "./reviews";

const push = vi.hoisted(() => vi.fn());
// The buttons push from handlers, through the bridge, from where they are.
vi.mock("~/i18n/router", () => ({
  router: { push: (href: string) => push(href) },
}));
window.history.replaceState(null, "", "/p/1/phone");
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const review = (id: string): ProductReview => ({
  id,
  rating: 4,
  recommend: "yes",
  title: `Title ${id}`,
  pros: ["Light"],
  cons: [],
  body: "Does what it says.",
  author: "Omar F.",
  authorPhoto: null,
  isBuyer: true,
  variantLabel: "Black",
  store: "TechHub",
  likes: 5,
  dislikes: 1,
  createdAt: "2026-12-01T10:00:00.000Z",
  original:
    id === "c"
      ? {
          lang: "fa",
          title: "سبک",
          pros: ["سبک"],
          cons: [],
          body: "همان کاری را می‌کند که می‌گوید.",
        }
      : null,
});
const PENDING: OwnReviews["review"] = {
  id: "me",
  rating: 5,
  recommend: "yes",
  title: "Mine",
  pros: [],
  cons: [],
  body: "I like it a lot.",
  status: "pending",
  original: null,
};

let own: OwnReviews;
const fetched = vi.fn<typeof fetch>((input, init) => {
  const url = String(input);
  const method = init?.method ?? "GET";
  if (url.includes("/votes/")) {
    const vote = { id: "b", value: 1, likes: 6, dislikes: 1 };
    return Promise.resolve(Response.json({ data: vote }));
  }
  if (url.endsWith("/reviews/me")) {
    if (method === "PUT") own = { ...own, review: PENDING };
    if (method === "DELETE") own = { ...own, review: null };
    return Promise.resolve(Response.json({ data: own }));
  }
  const second = url.includes("cursor=");
  return Promise.resolve(
    Response.json({
      data: second ? [review("b"), review("c")] : [review("a"), review("b")],
      meta: {
        nextCursor: second ? null : "next",
        total: 3,
        avg: 4,
        stars: { 5: 0, 4: 3, 3: 0, 2: 0, 1: 0 },
      },
    }),
  );
});
const asked = (method: string, path: RegExp) =>
  fetched.mock.calls.filter(
    ([url, init]) =>
      (init?.method ?? "GET") === method && path.test(String(url)),
  );

beforeEach(() => {
  own = { review: null, votes: [] };
  vi.stubGlobal("fetch", fetched);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  fetched.mockClear();
  push.mockClear();
  document.cookie = "csrf_token=; max-age=0; path=/";
});

const show = (reviewSummary: ProductDetail["reviewSummary"] = null) =>
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <NuqsTestingAdapter hasMemory>
        <NextIntlClientProvider locale="en" messages={messages}>
          <Reviews
            product={{ id: "p1", rating: { avg: 4, count: 3 }, reviewSummary }}
            item={{ title: "Phone", image: "/a.webp", variantLabel: "Black" }}
          />
        </NextIntlClientProvider>
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
const signedIn = () => (document.cookie = "csrf_token=t; path=/");

it("shows the AI summary only when there is one", () => {
  show({ text: "Buyers love it.", count: 3 });
  const card = screen.getByRole("complementary", { name: "Review summary" });
  expect(card.textContent).toContain("Buyers love it.");
  expect(card.textContent).toContain("Written by AI from 3 reviews");
  cleanup();
  show();
  expect(screen.queryByText("Review summary")).toBeNull();
});

it("shows more reviews, none of them twice", async () => {
  show();
  await userEvent.click(
    await screen.findByRole("button", { name: "Show more reviews" }),
  );
  await screen.findByText("Title c");
  expect(screen.getAllByText(/^Title/).map((e) => e.textContent)).toEqual([
    "Title a",
    "Title b",
    "Title c",
  ]);
  expect(
    screen.queryByRole("button", { name: "Show more reviews" }),
  ).toBeNull();
});

it("sends guests to sign in, to write or to vote", async () => {
  show();
  await screen.findByText("Title a");
  await userEvent.click(
    screen.getAllByRole("button", { name: "Write a review" })[0]!,
  );
  await userEvent.click(
    screen.getAllByRole("button", { name: /^Like this review/ })[0]!,
  );
  expect(push).toHaveBeenCalledTimes(2);
  expect(asked("GET", /reviews\/me$/)).toHaveLength(0);
});

it("a vote shows the server's counts", async () => {
  signedIn();
  show();
  const row = (await screen.findByText("Title b")).closest("article")!;
  await waitFor(() => expect(asked("GET", /reviews\/me$/)).toHaveLength(1));
  await userEvent.click(within(row).getByRole("button", { name: /^Like/ }));
  await waitFor(() =>
    expect(within(row).getByRole("button", { name: /^Like/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    ),
  );
  expect(
    within(row).getByRole("button", { name: "Like this review (6)" }),
  ).toBeVisible();
});

it("edits the waiting review from its menu, only once something changed, and deletes it", async () => {
  own = { review: PENDING, votes: [] };
  signedIn();
  show();
  const card = await screen.findByRole("article", { name: "Your review" });
  expect(card).toHaveTextContent("In review");
  const menu = () =>
    userEvent.click(within(card).getByRole("button", { name: "More actions" }));
  await menu();
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit review" }),
  );
  const save = await screen.findByRole("button", { name: "Save changes" });
  expect(save).toHaveAttribute("aria-disabled", "true");
  // Deleting lives in the menu only.
  expect(screen.queryByRole("button", { name: "Delete review" })).toBeNull();
  await userEvent.type(screen.getByLabelText(/^Title/), "!");
  await waitFor(() =>
    expect(save).not.toHaveAttribute("aria-disabled", "true"),
  );
  await userEvent.click(save);
  await waitFor(() => expect(asked("PUT", /reviews\/me$/)).toHaveLength(1));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await menu();
  await userEvent.click(
    await screen.findByRole("button", { name: "Delete review" }),
  );
  expect(screen.getByText("Delete your review?")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Delete review" }));
  await waitFor(() => expect(asked("DELETE", /reviews\/me$/)).toHaveLength(1));
  expect(
    (await screen.findAllByRole("button", { name: "Write a review" })).length,
  ).toBeGreaterThan(0);
});

it("shows a translated review as written on request", async () => {
  show();
  await userEvent.click(
    await screen.findByRole("button", { name: "Show more reviews" }),
  );
  const title = await screen.findByText("Title c");
  const card = title.closest("article")!;
  expect(within(card).getByText("Translated")).toBeTruthy();
  await userEvent.click(
    within(card).getByRole("button", { name: "Show original" }),
  );
  expect(within(card).getAllByText("سبک")[0]!.getAttribute("lang")).toBe("fa");
  expect(within(card).queryByText("Title c")).toBeNull();
  await userEvent.click(
    within(card).getByRole("button", { name: "Show translation" }),
  );
  expect(within(card).getByText("Title c")).toBeTruthy();
  // Only translated ones have the line.
  const plain = screen.getByText("Title a").closest("article")!;
  expect(within(plain).queryByText("Translated")).toBeNull();
});

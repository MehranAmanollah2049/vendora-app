import { QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { StoreDetail } from "~/modules/stores/types";

import { StoreHeader, StorePanels, StoreTabs } from "./store-header";

const push = vi.hoisted(() => vi.fn<(href: string) => void>());
// The buttons push from handlers, through the bridge, from where they are.
vi.mock("~/i18n/router", () => ({
  router: { push: (href: string) => push(href) },
}));
window.history.replaceState(null, "", "/stores/techhub");
vi.mock("~/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ push }),
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/widgets/stories/store-stories", () => ({
  StoreStoryLogo: ({ logo }: { logo: (size: number) => React.ReactNode }) =>
    logo(112),
  HighlightsRow: () => null,
}));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const STORE: StoreDetail = {
  slug: "techhub",
  name: "TechHub",
  isPlatform: false,
  logo: null,
  description: "Phones and laptops.",
  city: "Dubai",
  country: "United Arab Emirates",
  rating: { avg: 4.6, count: 2 },
  salesCount: 40,
  productCount: 7,
  likes: 5,
  businessType: "company",
  createdAt: "2020-03-10T00:00:00Z",
  shipsInDays: 1,
  returnDays: 0,
};
const REVIEWS = {
  data: [
    {
      id: "r1",
      rating: 5,
      title: "Great",
      body: "Works as described.",
      author: "Omar F.",
      createdAt: "2026-12-01T00:00:00Z",
      product: { slug: "phone", title: "Phone" },
      variantLabel: "Black",
    },
  ],
  meta: {
    nextCursor: null,
    total: 2,
    stars: { 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 },
  },
};
const item = (productId: string, reviewed: boolean) => ({
  productId,
  title: productId,
  image: "/x.webp",
  variantLabel: "",
  deliveredAt: "2026-12-02T00:00:00Z",
  reviewed,
});

let reviewable: ReturnType<typeof item>[];
let calls: { method: string; path: string; body: unknown }[];

const signIn = () => (document.cookie = "csrf_token=t; path=/");

beforeEach(() => {
  reviewable = [];
  calls = [];
  push.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>((input, init) => {
      const path = String(input).replace(/^.*\/api\/v1/, "");
      const method = init?.method ?? "GET";
      if (method !== "GET") {
        calls.push({
          method,
          path,
          body: init?.body ? JSON.parse(init.body as string) : undefined,
        });
      }
      if (path.endsWith("/reviews")) {
        return Promise.resolve(Response.json(REVIEWS));
      }
      const data = path.endsWith("/reviewable")
        ? reviewable
        : path.endsWith("/like")
          ? { likes: method === "PUT" ? 6 : 5, liked: method === "PUT" }
          : path.endsWith("/reviews/me")
            ? { id: "new", status: "pending" }
            : [];
      return Promise.resolve(Response.json({ data }));
    }),
  );
});
afterEach(() => {
  cleanup();
  document.cookie = "csrf_token=; path=/; max-age=0";
  vi.unstubAllGlobals();
});

function show(tab = "") {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NuqsTestingAdapter searchParams={tab} hasMemory>
        <QueryClientProvider client={makeQueryClient()}>
          <StoreTabs>
            <StoreHeader store={STORE} />
            <StorePanels store={STORE}>the products</StorePanels>
          </StoreTabs>
        </QueryClientProvider>
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getAllByRole("button", { name })[0]!);

it("shows the products first, and the reviews from the rating's tile", async () => {
  show();
  expect(screen.getByText("the products")).toBeTruthy();
  expect(screen.getByText("Member since March 2020")).toBeTruthy();
  expect(screen.getByText("No returns")).toBeTruthy();
  click("See reviews");
  expect(await screen.findByText("Works as described.")).toBeTruthy();
  expect(screen.getByText("Bought: Phone · Black")).toBeTruthy();
});

it("likes the store and takes it back", async () => {
  signIn();
  show();
  click("Like TechHub, 5 likes");
  await screen.findAllByRole("button", {
    name: "Like TechHub, 6 likes",
    pressed: true,
  });
  // Sent once the taps stop.
  await waitFor(() => expect(calls.map((c) => c.method)).toEqual(["PUT"]));
  click("Like TechHub, 6 likes");
  await screen.findAllByRole("button", {
    name: "Like TechHub, 5 likes",
    pressed: false,
  });
  await waitFor(() =>
    expect(calls.map((c) => c.method)).toEqual(["PUT", "DELETE"]),
  );
});

it("sends nothing when a like is quickly taken back", async () => {
  signIn();
  const loaded = vi.fn<() => void>();
  const real = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation((input, init) => {
    if (String(input).endsWith("/me/store-likes")) loaded();
    return real(input, init);
  });
  show();
  await waitFor(() => expect(loaded).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r));
  click("Like TechHub, 5 likes");
  await screen.findAllByRole("button", { name: "Like TechHub, 6 likes" });
  click("Like TechHub, 6 likes");
  await screen.findAllByRole("button", { name: "Like TechHub, 5 likes" });
  await new Promise((r) => setTimeout(r, 600));
  expect(calls).toEqual([]);
});

it("asks guests to sign in, then brings them back", () => {
  show();
  click("Like TechHub, 5 likes");
  expect(push).toHaveBeenCalledWith(
    expect.stringMatching(/^\/login\?returnTo=.*techhub/),
  );
  expect(calls).toEqual([]);
});

it("fills the heart at once and takes it back if the like fails", async () => {
  signIn();
  const loaded = vi.fn<() => void>();
  const real = vi.mocked(fetch).getMockImplementation()!;
  vi.mocked(fetch).mockImplementation((input, init) => {
    if (init?.method === "PUT") {
      return Promise.resolve(
        Response.json({ error: { code: "X" } }, { status: 500 }),
      );
    }
    if (String(input).endsWith("/me/store-likes")) loaded();
    return real(input, init);
  });
  show();
  await waitFor(() => expect(loaded).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r));
  click("Like TechHub, 5 likes");
  await screen.findAllByRole("button", {
    name: "Like TechHub, 6 likes",
    pressed: true,
  });
  await screen.findAllByRole("button", {
    name: "Like TechHub, 5 likes",
    pressed: false,
  });
});

it("posts a review of a delivered product, once it is complete", async () => {
  signIn();
  reviewable = [item("old", true), item("phone", false)];
  show("?tab=reviews");
  click("Write a review");
  const phone = await screen.findByRole("radio", { name: /phone/ });
  expect(
    screen.getByRole<HTMLInputElement>("radio", { name: /old/ }).disabled,
  ).toBe(true);
  fireEvent.click(phone);
  click("Continue");

  const post = screen.getByRole("button", {
    name: "Post review",
  });
  fireEvent.click(screen.getByRole("radio", { name: "Good" }));
  fireEvent.change(screen.getByLabelText(/^Title/), {
    target: { value: "Nice" },
  });
  // Typed, but never added with the button.
  const pros = screen.getByLabelText(/^Pros/);
  fireEvent.change(pros, { target: { value: "Fast" } });
  fireEvent.blur(pros);
  const body = screen.getByLabelText(/^Your review/);
  // Any length will do, but not only spaces.
  fireEvent.change(body, { target: { value: "   " } });
  await waitFor(() => expect(post.ariaDisabled).toBe("true"));
  fireEvent.change(body, { target: { value: "Long enough now." } });
  await waitFor(() => expect(post.ariaDisabled).not.toBe("true"));
  fireEvent.click(post);

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(calls).toEqual([
    {
      method: "PUT",
      path: "/products/phone/reviews/me",
      body: {
        rating: 4,
        title: "Nice",
        pros: ["Fast"],
        cons: [],
        body: "Long enough now.",
        store: "techhub",
      },
    },
  ]);
});

it("says there is nothing to review, and leads to the products", async () => {
  signIn();
  show("?tab=reviews");
  click("Write a review");
  expect(await screen.findByText("Nothing to review yet")).toBeTruthy();
  click("Browse TechHub's products");
  expect(await screen.findByText("the products")).toBeTruthy();
});

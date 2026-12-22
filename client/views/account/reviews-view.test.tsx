import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { MyQuestion } from "~/modules/questions/types";
import type { MyReview, PostStatus } from "~/modules/reviews/types";

import { ReviewsView } from "./reviews-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account/reviews",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/components/animated-number", () => ({
  AnimatedNumber: ({ value }: { value: number }) => value,
}));

const product = { id: "p1", slug: "phone", title: "Phone", image: null };
const review = (
  title: string,
  status: PostStatus,
  reason: string | null = null,
): MyReview => ({
  id: title,
  rating: 4,
  recommend: "yes",
  title,
  pros: [],
  cons: [],
  body: "Body",
  original: null,
  status,
  reason,
  isBuyer: true,
  variantLabel: "",
  likes: 2,
  dislikes: 0,
  createdAt: "2026-12-13T10:00:00.000Z",
  product,
});
const question = (
  body: string,
  status: PostStatus,
  reason: string | null = null,
): MyQuestion => ({
  id: body,
  body,
  original: null,
  likes: 0,
  dislikes: 0,
  createdAt: "2026-12-13T10:00:00.000Z",
  answerCount: status === "approved" ? 1 : 0,
  status,
  reason,
  answer:
    status === "approved"
      ? {
          id: "a",
          body: "Yes, it does.",
          original: null,
          author: "Vendora",
          authorPhoto: null,
          badge: "seller",
          likes: 0,
          dislikes: 0,
          createdAt: "2026-12-14T10:00:00.000Z",
        }
      : null,
  product,
});
const answer = (data: unknown[]) =>
  Response.json({
    data,
    meta: {
      page: 1,
      limit: 20,
      total: data.length,
      totalPages: 1,
      counts: { reviews: 4, questions: 2 },
    },
  });

beforeEach(() => {
  document.cookie = "csrf_token=t";
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url.includes("/me/questions")
          ? answer([
              question("Does it fold?", "approved"),
              question("Call me?", "rejected", "No phone numbers."),
            ])
          : answer([
              review("Great", "approved"),
              review("Waiting", "pending"),
              review("Ads", "rejected", "Links aren't allowed."),
              review("Gone", "hidden", "It had a phone number."),
            ]),
      ),
    ),
  );
});

function show(search = "") {
  const client = makeQueryClient();
  client.setDefaultOptions({ queries: { retry: false } });
  render(
    <NuqsTestingAdapter searchParams={search}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <QueryClientProvider client={client}>
          <ReviewsView />
        </QueryClientProvider>
      </NextIntlClientProvider>
    </NuqsTestingAdapter>,
  );
}

const itemOf = async (text: string) =>
  (await screen.findByText(text)).closest("li")!;

it("shows each review's status with the admin's reason", async () => {
  show();
  const great = await itemOf("Great");
  expect(screen.getByRole("tab", { name: /Reviews/ })).toHaveTextContent("4");
  expect(within(great).queryByText(/In review|Rejected|Hidden/)).toBeNull();
  expect(await itemOf("Waiting")).toHaveTextContent("In review");
  const ads = await itemOf("Ads");
  expect(ads).toHaveTextContent("Rejected");
  expect(ads).toHaveTextContent("Not published: Links aren't allowed.");
  const gone = await itemOf("Gone");
  expect(gone).toHaveTextContent("Hidden");
  expect(gone).toHaveTextContent("An admin hid this review: It had a phone");
  expect(within(gone).getByRole("button", { name: "Edit" })).toBeTruthy();
});

it("shows questions with their answer or their reason", async () => {
  show("?tab=questions");
  const fold = await itemOf("Does it fold?");
  expect(fold).toHaveTextContent("1 answer");
  expect(fold).toHaveTextContent("Yes, it does.");
  const call = await itemOf("Call me?");
  expect(call).toHaveTextContent("Rejected");
  expect(call).toHaveTextContent("Not published: No phone numbers.");
  expect(within(call).getByRole("button", { name: "Edit" })).toBeTruthy();
  expect(within(call).getByRole("button", { name: "Delete" })).toBeTruthy();
});

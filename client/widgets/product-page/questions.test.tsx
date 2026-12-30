import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { Answer, OwnQuestions, Question } from "~/modules/questions/types";

import { Questions } from "./questions";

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

const answer = (id: string): Answer => ({
  id,
  body: `Answer ${id}`,
  author: "TechHub",
  authorPhoto: null,
  badge: "seller",
  likes: 0,
  dislikes: 0,
  createdAt: "2026-12-01T10:00:00.000Z",
  original: null,
});
const QUESTION: Question = {
  id: "q1",
  body: "Is a charger included?",
  author: "Omar F.",
  authorPhoto: null,
  likes: 2,
  dislikes: 0,
  createdAt: "2026-12-01T10:00:00.000Z",
  original: null,
  answerCount: 3,
  answers: [answer("a1"), answer("a2")],
  answersCursor: "c",
};

let own: OwnQuestions;
const fetched = vi.fn<typeof fetch>((input, init) => {
  const url = String(input);
  const method = init?.method ?? "GET";
  const json = (data: unknown, meta?: unknown) =>
    Promise.resolve(Response.json({ data, meta }));
  if (method === "DELETE") {
    own = { ...own, questions: [] };
    return Promise.resolve(new Response(null, { status: 204 }));
  }
  if (method === "POST") return json({ id: "new", status: "pending" });
  if (method === "PATCH") return json({ id: "mine", status: "pending" });
  if (url.endsWith("/questions/me")) return json(own);
  if (url.includes("/answers"))
    return json([answer("a3")], { nextCursor: null });
  return json([QUESTION], { nextCursor: null, total: 1 });
});
const asked = (method: string, path: RegExp) =>
  fetched.mock.calls.filter(
    ([url, init]) =>
      (init?.method ?? "GET") === method && path.test(String(url)),
  );

beforeEach(() => {
  own = { questions: [], answers: [], votes: [] };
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

const show = () =>
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <Questions
          product={{ id: "p1", questionCount: 1 }}
          item={{ title: "Phone", image: "/a.webp", variantLabel: "Black" }}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const signedIn = () => (document.cookie = "csrf_token=t; path=/");

it("shows the next answers after the first ones", async () => {
  show();
  await screen.findByText("Answer a2");
  await userEvent.click(
    screen.getByRole("button", { name: "Show 1 more answer" }),
  );
  await screen.findByText("Answer a3");
  expect(asked("GET", /\/questions\/q1\/answers\?cursor=c$/)).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /more answer/ })).toBeNull();
});

it("sends guests to sign in, to ask or to answer", async () => {
  show();
  await screen.findByText("Answer a1");
  await userEvent.click(
    screen.getAllByRole("button", { name: "Ask a question" })[0]!,
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Answer this question" }),
  );
  expect(push).toHaveBeenCalledTimes(2);
});

it("asks a question, only once something is written", async () => {
  signedIn();
  show();
  await screen.findByText("Answer a1");
  await userEvent.click(
    screen.getAllByRole("button", { name: "Ask a question" })[0]!,
  );
  const post = await screen.findByRole("button", { name: "Post question" });
  await userEvent.type(screen.getByLabelText(/^Your question/), "   ");
  expect(post).toHaveAttribute("aria-disabled", "true");
  await userEvent.type(screen.getByLabelText(/^Your question/), "Case?");
  await waitFor(() =>
    expect(post).not.toHaveAttribute("aria-disabled", "true"),
  );
  await userEvent.click(post);
  await waitFor(() =>
    expect(asked("POST", /\/products\/p1\/questions$/)).toHaveLength(1),
  );
});

it("edits the person's waiting question from its menu, as written", async () => {
  own = {
    questions: [
      { id: "mine", body: "Does it float?", original: null, status: "pending" },
    ],
    answers: [],
    votes: [],
  };
  signedIn();
  show();
  const card = await screen.findByRole("article", { name: "Your question" });
  await userEvent.click(
    within(card).getByRole("button", { name: "More actions" }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit question" }),
  );
  const field = await within(await screen.findByRole("dialog")).findByRole(
    "textbox",
  );
  expect(field).toHaveValue("Does it float?");
  const save = screen.getByRole("button", { name: "Save changes" });
  expect(save).toHaveAttribute("aria-disabled", "true");
  await userEvent.type(field, " In salt water?");
  await waitFor(() =>
    expect(save).not.toHaveAttribute("aria-disabled", "true"),
  );
  await userEvent.click(save);
  await waitFor(() =>
    expect(asked("PATCH", /\/questions\/mine$/)).toHaveLength(1),
  );
});

it("shows the person's waiting question, and deletes it", async () => {
  own = {
    questions: [
      { id: "mine", body: "Does it float?", original: null, status: "pending" },
    ],
    answers: [],
    votes: [],
  };
  signedIn();
  show();
  const card = await screen.findByRole("article", { name: "Your question" });
  expect(card).toHaveTextContent("In review");
  await userEvent.click(
    within(card).getByRole("button", { name: "More actions" }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Delete question" }),
  );
  expect(await screen.findByText("Delete your question?")).toBeVisible();
  await userEvent.click(
    screen.getByRole("button", { name: "Delete question" }),
  );
  await waitFor(() =>
    expect(asked("DELETE", /\/questions\/mine$/)).toHaveLength(1),
  );
  await waitFor(() =>
    expect(screen.queryByRole("article", { name: "Your question" })).toBeNull(),
  );
});

import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import type { MySession, Security, User } from "~/modules/auth/types";

import { bySeen, ProfileView } from "./profile-view";

vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ replace: vi.fn<() => void>() }),
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  usePathname: () => "/account/profile",
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("~/lib/telegram", () => ({
  loadTelegramLogin: () => Promise.reject(new Error("offline")),
  requestTelegramToken: vi.fn<() => void>(),
  TelegramPopupBlockedError: class extends Error {},
}));

const USER: User = {
  id: "u1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "user",
  storeId: null,
  avatarUrl: null,
  locale: "en",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const SECURITY: Security = {
  hasPassword: true,
  emailChange: null,
  google: true,
  telegram: null,
  twoFactor: null,
  verification: { methods: [], verifiedUntil: null },
};
const SESSIONS: MySession[] = [
  {
    id: "s1",
    device: "Chrome on Windows",
    createdAt: "2026-12-20T10:00:00.000Z",
    lastUsedAt: new Date().toISOString(),
    current: true,
  },
  {
    id: "s2",
    device: "Safari on iPhone",
    createdAt: "2026-12-19T10:00:00.000Z",
    lastUsedAt: "2026-12-19T10:00:00.000Z",
    current: false,
  },
];

type Call = { method: string; path: string; body: unknown };
let calls: Call[];
/** `METHOD /path` → the answer; reads default to the fixtures. */
let answers: Record<string, () => Response>;

beforeEach(() => {
  document.cookie = "csrf_token=t";
  calls = [];
  answers = {};
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const path = url.replace("/api/v1", "");
      calls.push({
        method,
        path,
        body:
          typeof init?.body === "string" ? JSON.parse(init.body) : init?.body,
      });
      const custom = answers[`${method} ${path}`];
      if (custom) return Promise.resolve(custom());
      const reads: Record<string, unknown> = {
        "/me": { user: USER },
        "/me/security": SECURITY,
        "/me/sessions": SESSIONS,
      };
      if (method === "GET" && path in reads) {
        return Promise.resolve(Response.json({ data: reads[path] }));
      }
      return Promise.resolve(new Response(null, { status: 204 }));
    }),
  );
});

function show() {
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProfileView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const sent = (method: string, path: string) =>
  calls.filter((c) => c.method === method && c.path === path);
/** The settings row whose text includes `text`. */
const rowOf = async (text: string) =>
  (await screen.findByText(text)).closest("li")!;

it("saves the profile from its dialog once something changed", async () => {
  const user = show();
  await user.click(await screen.findByRole("button", { name: "Edit profile" }));
  const dialog = await screen.findByRole("dialog");
  const save = within(dialog).getByRole("button", { name: "Save changes" });
  expect(save).toHaveAttribute("aria-disabled", "true");
  answers["PATCH /me"] = () =>
    Response.json({ data: { user: { ...USER, name: "Ada King" } } });
  const name = within(dialog).getByRole("textbox", { name: "Full name" });
  await user.clear(name);
  await user.type(name, "Ada King");
  await user.click(save);
  await waitFor(() =>
    expect(sent("PATCH", "/me")[0]?.body).toEqual({ name: "Ada King" }),
  );
});

it("sends a confirm link to a new email and says where it went", async () => {
  const user = show();
  await user.click(
    within(await rowOf("ada@example.com")).getByRole("button", {
      name: "Change",
    }),
  );
  const input = screen.getByRole("textbox", { name: "New email" });
  await user.type(input, "not-an-email");
  await user.click(screen.getByRole("button", { name: "Send link" }));
  expect(await screen.findByText(/Enter a valid email/)).toBeInTheDocument();
  expect(sent("POST", "/me/email")).toHaveLength(0);

  const change = {
    email: "new@example.com",
    expiresAt: "2026-12-22T12:00:00Z",
  };
  answers["POST /me/email"] = () =>
    Response.json({ data: { emailChange: change } }, { status: 202 });
  answers["GET /me/security"] = () =>
    Response.json({ data: { ...SECURITY, emailChange: change } });
  await user.clear(input);
  await user.type(input, "new@example.com");
  await user.click(screen.getByRole("button", { name: "Send link" }));
  expect(await screen.findByText("Check your inbox")).toBeInTheDocument();
  expect(screen.getByText("new@example.com")).toBeInTheDocument();
  expect(sent("POST", "/me/email")[0]?.body).toEqual({
    newEmail: "new@example.com",
  });
});

it("shows a taken email on the field", async () => {
  answers["POST /me/email"] = () =>
    Response.json(
      { error: { code: "EMAIL_TAKEN", message: "", requestId: "r" } },
      { status: 409 },
    );
  const user = show();
  await user.click(
    within(await rowOf("ada@example.com")).getByRole("button", {
      name: "Change",
    }),
  );
  await user.type(
    screen.getByRole("textbox", { name: "New email" }),
    "taken@example.com",
  );
  await user.click(screen.getByRole("button", { name: "Send link" }));
  expect(
    await screen.findByText("An account with this email already exists"),
  ).toBeInTheDocument();
});

it("changes the password, checking the repeat first", async () => {
  const user = show();
  await user.click(
    within(await rowOf("Password")).getByRole("button", { name: "Change" }),
  );
  const dialog = await screen.findByRole("dialog");
  const update = within(dialog).getByRole("button", {
    name: "Update password",
  });
  expect(update).toHaveAttribute("aria-disabled", "true");
  await user.type(
    within(dialog).getByLabelText("Current password"),
    "old-pass-1",
  );
  await user.type(
    within(dialog).getByLabelText("New password"),
    "blue-lantern-42",
  );
  await user.type(
    within(dialog).getByLabelText("Repeat new password"),
    "blue-lantern",
  );
  await user.click(update);
  expect(
    await within(dialog).findByText("The passwords don't match"),
  ).toBeInTheDocument();
  expect(sent("PATCH", "/me/password")).toHaveLength(0);

  await user.type(within(dialog).getByLabelText("Repeat new password"), "-42");
  await user.click(update);
  await waitFor(() =>
    expect(sent("PATCH", "/me/password")[0]?.body).toEqual({
      currentPassword: "old-pass-1",
      newPassword: "blue-lantern-42",
    }),
  );
});

it("puts a wrong current password on its field", async () => {
  answers["PATCH /me/password"] = () =>
    Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "",
          details: {
            fields: { currentPassword: "That isn't your current password" },
          },
          requestId: "r",
        },
      },
      { status: 422 },
    );
  const user = show();
  await user.click(
    within(await rowOf("Password")).getByRole("button", { name: "Change" }),
  );
  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getByLabelText("Current password"), "wrong-1");
  await user.type(
    within(dialog).getByLabelText("New password"),
    "blue-lantern-42",
  );
  await user.type(
    within(dialog).getByLabelText("Repeat new password"),
    "blue-lantern-42",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Update password" }),
  );
  expect(
    await within(dialog).findByText("That isn't your current password"),
  ).toBeInTheDocument();
});

it("lists devices and signs one out", async () => {
  const user = show();
  expect(await screen.findByText("This device")).toBeInTheDocument();
  const row = screen.getByText("Safari on iPhone").closest("li")!;
  await user.click(within(row).getByRole("button", { name: "Sign out" }));
  await waitFor(() =>
    expect(sent("DELETE", "/me/sessions/s2")).toHaveLength(1),
  );
});

it("disconnects Google", async () => {
  const user = show();
  await user.click(await screen.findByRole("button", { name: "Disconnect" }));
  await waitFor(() => expect(sent("DELETE", "/me/google")).toHaveLength(1));
});

it("keeps this device first, then the active ones, then the rest by last seen", () => {
  const at = (min: number) =>
    new Date(Date.UTC(2026, 11, 25, 12, min)).toISOString();
  const s = (id: string, used: number, current = false): MySession => ({
    id,
    device: id,
    createdAt: at(0),
    lastUsedAt: at(used),
    current,
  });
  const sessions = [
    s("old", 1),
    s("online", 2),
    s("me", 3, true),
    s("left", 4),
  ];
  const live = {
    online: new Set(["online"]),
    // "old" closed its tab after "left" was last used.
    leftAt: new Map([["old", Date.parse(at(5))]]),
  };
  expect(bySeen(sessions, live).map((x) => x.id)).toEqual([
    "me",
    "online",
    "old",
    "left",
  ]);
});

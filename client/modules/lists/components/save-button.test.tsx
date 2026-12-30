import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeQueryClient } from "~/lib/query-client";
import messages from "~/messages/en.json";
import { Toaster } from "~/ui/sonner";
import { useSignOut } from "~/modules/auth/queries";

import type { FavoriteList } from "../types";
import { SaveButton } from "./save-button";

const push = vi.fn();
// The buttons push from handlers, through the bridge, from where they are.
vi.mock("~/i18n/router", () => ({
  router: { push: (href: string) => push(href) },
}));
window.history.replaceState(null, "", "/p/1/phone");
vi.mock("~/i18n/navigation", () => ({
  useRouter: () => ({ push }),
}));

let lists: FavoriteList[];
const calls: string[] = [];
beforeEach(() => {
  calls.length = 0;
  push.mockClear();
  document.cookie = "csrf_token=t; path=/";
  lists = [
    {
      id: "fav",
      name: "Favorites",
      isDefault: true,
      productIds: [],
      previews: [],
    },
  ];
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url}`);
    if (method === "PATCH") {
      const { name } = JSON.parse(init!.body as string) as { name: string };
      return Promise.resolve(Response.json({ data: { id: "gifts", name } }));
    }
    // Like the server, so a refetch after a save sees it.
    const item = /\/lists\/(\w+)\/items\/(\w+)$/.exec(url);
    if (item) {
      const [, list, product] = item;
      lists = lists.map((l) =>
        l.id !== list
          ? l
          : {
              ...l,
              productIds: [
                ...(method === "PUT" ? [product!] : []),
                ...l.productIds.filter((id) => id !== product),
              ],
            },
      );
    }
    if (method !== "GET")
      return Promise.resolve(new Response(null, { status: 204 }));
    return Promise.resolve(Response.json({ data: lists }));
  });
});

function SignOut() {
  const { mutate } = useSignOut();
  return (
    <button type="button" onClick={() => mutate()}>
      Sign out
    </button>
  );
}

function show() {
  render(
    <QueryClientProvider client={makeQueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <SaveButton productId="p1" label="Save Phone" />
        <SignOut />
        <Toaster dir="ltr" closeLabel="Close" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
const heart = () => screen.getByRole("button", { name: "Save Phone" });
const ready = () => waitFor(() => expect(calls).toContain("GET /api/v1/lists"));

describe("SaveButton", () => {
  it("with Favorites only, saves at once and removes on the next tap", async () => {
    const user = show();
    await ready();
    await user.click(heart());
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("true"),
    );
    await waitFor(() =>
      expect(calls).toContain("PUT /api/v1/lists/fav/items/p1"),
    );
    await user.click(heart());
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("false"),
    );
    await waitFor(() =>
      expect(calls).toContain("DELETE /api/v1/lists/fav/items/p1"),
    );
  });

  it("follows quick taps at once and sends only the last one", async () => {
    const user = show();
    await ready();
    for (const pressed of ["true", "false", "true"]) {
      await user.click(heart());
      expect(heart().getAttribute("aria-pressed")).toBe(pressed);
    }
    await waitFor(() =>
      expect(calls).toContain("PUT /api/v1/lists/fav/items/p1"),
    );
    expect(calls.filter((c) => !c.startsWith("GET"))).toEqual([
      "PUT /api/v1/lists/fav/items/p1",
    ]);
  });

  it("holds taps while a save is out and then sends only what is left", async () => {
    const real = fetch;
    let finish = () => {};
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      if (init?.method !== "PUT") return real(url, init);
      calls.push(`PUT ${url}`);
      return new Promise((resolve) => {
        finish = () => resolve(new Response(null, { status: 204 }));
      });
    });
    const user = show();
    await ready();
    await user.click(heart());
    await waitFor(() =>
      expect(calls).toContain("PUT /api/v1/lists/fav/items/p1"),
    );
    // Two more taps while it is out: they end where it went.
    await user.click(heart());
    expect(heart().getAttribute("aria-pressed")).toBe("false");
    await user.click(heart());
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    await new Promise((r) => setTimeout(r, 600));
    finish();
    await new Promise((r) => setTimeout(r, 600));
    expect(calls.filter((c) => !c.startsWith("GET"))).toEqual([
      "PUT /api/v1/lists/fav/items/p1",
    ]);
    expect(heart().getAttribute("aria-pressed")).toBe("true");
  });

  it("with lists of one's own, saves only the picks on Done", async () => {
    lists.push({
      id: "gifts",
      name: "Gifts",
      isDefault: false,
      productIds: [],
      previews: [],
    });
    const user = show();
    await ready();
    await user.click(heart());
    await user.click(await screen.findByRole("checkbox", { name: "Gifts" }));
    expect(calls.filter((c) => !c.startsWith("GET"))).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("true"),
    );
    expect(calls).toContain("PUT /api/v1/lists/gifts/items/p1");
    expect(calls).not.toContain("PUT /api/v1/lists/fav/items/p1");
  });

  it("empties the heart at once on signing out", async () => {
    lists[0]!.productIds = ["p1"];
    const user = show();
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("true"),
    );
    document.cookie = "csrf_token=; path=/; max-age=0";
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("false"),
    );
  });

  it("takes a filled heart out of every list, with no sheet", async () => {
    lists[0]!.productIds = ["p1"];
    lists.push({
      id: "gifts",
      name: "Gifts",
      isDefault: false,
      productIds: ["p1"],
      previews: [],
    });
    const user = show();
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("true"),
    );
    await user.click(heart());
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("false"),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() =>
      expect(calls).toContain("DELETE /api/v1/lists/fav/items/p1"),
    );
    expect(calls).toContain("DELETE /api/v1/lists/gifts/items/p1");
  });

  it("opens Change from the toast with the saved list ticked", async () => {
    // Sonner captures the pointer on press; jsdom has no such thing.
    Element.prototype.setPointerCapture ??= () => undefined;
    // Earlier tests' toasts may still be up, and this one comes once sent.
    toast.dismiss();
    const user = show();
    await ready();
    await user.click(heart());
    const changes = await screen.findAllByRole("button", { name: "Change" });
    await user.click(changes[0]!);
    const favorites = await screen.findByRole("checkbox", {
      name: "Favorites",
    });
    expect(favorites.getAttribute("aria-checked")).toBe("true");
  });

  it("renames and deletes a list in place", async () => {
    lists.push({
      id: "gifts",
      name: "Gifts",
      isDefault: false,
      productIds: [],
      previews: [],
    });
    const user = show();
    await ready();
    await user.click(heart());
    await user.click(
      await screen.findByRole("button", { name: "List actions" }),
    );
    await user.click(await screen.findByRole("button", { name: "Rename" }));
    const field = await screen.findByRole("textbox", { name: "List name" });
    await user.clear(field);
    await user.type(field, "Presents{Enter}");
    await screen.findByRole("checkbox", { name: "Presents" });
    expect(calls).toContain("PATCH /api/v1/lists/gifts");

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: "Presents" })).toBeNull(),
    );
    expect(calls).toContain("DELETE /api/v1/lists/gifts");
  });

  it("sends a guest to sign in and back", async () => {
    document.cookie = "csrf_token=; path=/; max-age=0";
    const user = show();
    await user.click(heart());
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/login?"));
    expect(calls).toEqual([]);
  });

  it("fills the heart on the tap and empties it if the save fails", async () => {
    const real = fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      init?.method === "PUT"
        ? Promise.resolve(
            Response.json({ error: { code: "X" } }, { status: 500 }),
          )
        : real(url, init),
    );
    const user = show();
    await ready();
    await user.click(heart());
    expect(heart().getAttribute("aria-pressed")).toBe("true");
    await waitFor(() =>
      expect(heart().getAttribute("aria-pressed")).toBe("false"),
    );
  });
});

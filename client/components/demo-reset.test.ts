import { beforeEach, describe, expect, it } from "vitest";

import { forgetBefore } from "./demo-reset";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]!.trim();
    if (name) document.cookie = `${name}=; path=/; max-age=0`;
  }
});

describe("forgetBefore", () => {
  it("drops what was kept before a reset", () => {
    localStorage.setItem("vendora:demo-reset", "2026-12-01T00:00:00.000Z");
    localStorage.setItem("vendora:stories-seen", '["a"]');
    document.cookie = "place=abc; path=/";
    document.cookie = "csrf_token=t; path=/";
    expect(forgetBefore("2026-12-29T00:00:00.000Z")).toBe(true);
    expect(localStorage.getItem("vendora:stories-seen")).toBeNull();
    // A session signed in since keeps working.
    expect(document.cookie).toBe("csrf_token=t");
    expect(localStorage.getItem("vendora:demo-reset")).toBe(
      "2026-12-29T00:00:00.000Z",
    );
  });

  it("keeps everything when there was no reset since", () => {
    localStorage.setItem("vendora:demo-reset", "2026-12-29T00:00:00.000Z");
    localStorage.setItem("cart", "[]");
    expect(forgetBefore("2026-12-29T00:00:00.000Z")).toBe(false);
    expect(localStorage.getItem("cart")).toBe("[]");
  });

  it("only notes the reset on a first visit", () => {
    localStorage.setItem("cart", "[]");
    expect(forgetBefore("2026-12-29T00:00:00.000Z")).toBe(false);
    expect(localStorage.getItem("cart")).toBe("[]");
    expect(localStorage.getItem("vendora:demo-reset")).not.toBeNull();
  });
});

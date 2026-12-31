import { renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { useScrolledDown } from "./use-scrolled-down";

const scrollTo = (y: number) => {
  window.scrollY = y;
  window.dispatchEvent(new Event("scroll"));
};

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => (run(), 1));
});

/** The element the hook's ref is on. */
const watched = (offset: number, untilEnd?: boolean) => {
  const node = document.createElement("div");
  renderHook(() => useScrolledDown(offset, untilEnd)).result.current(node);
  return () => node.hasAttribute("data-down");
};

it("is on while scrolling down past the offset, off going up or near the top", () => {
  const down = watched(100);
  scrollTo(80);
  expect(down()).toBe(false);
  scrollTo(300);
  expect(down()).toBe(true);
  // A hand resting on the wheel changes nothing.
  scrollTo(296);
  expect(down()).toBe(true);
  scrollTo(250);
  expect(down()).toBe(false);
  scrollTo(400);
  expect(down()).toBe(true);
  scrollTo(60);
  expect(down()).toBe(false);
});

it("turns off at the page end when asked to", () => {
  window.innerHeight = 800;
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: 2000,
  });
  const down = watched(100, true);
  scrollTo(300);
  expect(down()).toBe(true);
  scrollTo(1200);
  expect(down()).toBe(false);
});

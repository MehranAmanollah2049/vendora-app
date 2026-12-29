import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { useScrolledDown } from "./use-scrolled-down";

const scrollTo = (y: number) =>
  act(() => {
    window.scrollY = y;
    window.dispatchEvent(new Event("scroll"));
  });

it("is on while scrolling down past the offset, off going up or near the top", () => {
  const { result } = renderHook(() => useScrolledDown(100));
  scrollTo(80);
  expect(result.current).toBe(false);
  scrollTo(300);
  expect(result.current).toBe(true);
  // A hand resting on the wheel changes nothing.
  scrollTo(296);
  expect(result.current).toBe(true);
  scrollTo(250);
  expect(result.current).toBe(false);
  scrollTo(400);
  expect(result.current).toBe(true);
  scrollTo(60);
  expect(result.current).toBe(false);
});

it("turns off at the page end when asked to", () => {
  window.innerHeight = 800;
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: 2000,
  });
  const { result } = renderHook(() => useScrolledDown(100, true));
  scrollTo(300);
  expect(result.current).toBe(true);
  scrollTo(1200);
  expect(result.current).toBe(false);
});

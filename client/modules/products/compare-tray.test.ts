import { renderHook } from "@testing-library/react";
import { act } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import {
  ask,
  clearTray,
  setTray,
  togglePick,
  useAsked,
  usePick,
  useTray,
} from "./compare-tray";

const phones = { slug: "phones", name: "Phones" };
const laptops = { slug: "laptops", name: "Laptops" };
const item = (id: string) => ({ id, title: id, image: null });
const hook = <T>(use: () => T) => renderHook(use).result;
const pick = (id: string, category = phones) =>
  act(() => togglePick(item(id), category));

beforeEach(() => {
  act(() => {
    clearTray();
    ask(null);
  });
});

it("keeps picks on the device and drops them again", () => {
  const tray = hook(useTray);
  pick("a");
  pick("b");
  expect(tray.current).toEqual({
    category: phones,
    items: [item("a"), item("b")],
  });
  expect(localStorage.getItem("compare")).toContain('"id":"b"');
  pick("a");
  pick("b");
  expect(tray.current).toEqual({ category: null, items: [] });
});

it("has no room for a fourth on a phone, and says so per product", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("767"),
  }));
  const tray = hook(useTray);
  ["a", "b", "c", "d"].forEach((id) => pick(id));
  expect(tray.current.items).toHaveLength(3);
  expect(hook(() => usePick("a", "phones")).current).toBe("on");
  expect(hook(() => usePick("d", "phones")).current).toBe("full");
  // It would start a new list.
  expect(hook(() => usePick("d", "laptops")).current).toBe("off");
});

it("asks before another category takes over", () => {
  const tray = hook(useTray);
  const asked = hook(useAsked);
  pick("a");
  pick("x", laptops);
  expect(tray.current.category).toEqual(phones);
  expect(asked.current).toEqual({ category: laptops, items: [item("x")] });
  act(() => setTray(asked.current!));
  expect(tray.current.category).toEqual(laptops);
});

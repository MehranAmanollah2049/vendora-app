import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

import {
  endNavigation,
  startNavigation,
  startProgress,
  withProgress,
} from "./progress";

const shown = () => document.querySelector("#nprogress") !== null;
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

// One clock for all: a bar remembers when the one before it was gone.
beforeAll(() => void vi.useFakeTimers());
afterAll(() => void vi.useRealTimers());
afterEach(async () => {
  endNavigation();
  await pass(20_000);
});

it("shows one bar until the last wait is over", async () => {
  const end = startProgress();
  const other = startProgress();
  await pass(100);
  expect(document.querySelectorAll("#nprogress")).toHaveLength(1);
  other();
  other();
  await pass(1000);
  expect(shown()).toBe(true);
  end();
  await pass(1000);
  expect(shown()).toBe(false);
});

it("shows nothing for a quick answer, and ends when work fails", async () => {
  expect(await withProgress(Promise.resolve("ok"))).toBe("ok");
  await pass(500);
  expect(shown()).toBe(false);

  let fail!: (error: Error) => void;
  const work = withProgress(new Promise((_, reject) => (fail = reject)));
  const failed = expect(work).rejects.toThrow("no");
  await pass(200);
  expect(shown()).toBe(true);
  fail(new Error("no"));
  await failed;
  await pass(1000);
  expect(shown()).toBe(false);
});

it("lets a bar leave before the next one comes", async () => {
  const end = startProgress();
  await pass(200);
  end();
  const next = startProgress();
  await pass(590);
  expect(document.querySelector<HTMLElement>(".bar")!.style.transform).toBe(
    "translate3d(0px, 0px, 0px)",
  );
  await pass(20);
  expect(document.querySelectorAll("#nprogress")).toHaveLength(1);
  expect(document.querySelector<HTMLElement>(".bar")!.style.transform).toBe(
    "translate3d(-5%, 0px, 0px)",
  );
  next();
});

it("follows a navigation to another page only, and gives up on a lost one", async () => {
  startNavigation("/#top");
  await pass(200);
  expect(shown()).toBe(false);
  startNavigation("/products");
  startNavigation("/categories");
  await pass(200);
  expect(shown()).toBe(true);
  endNavigation();
  await pass(1000);
  expect(shown()).toBe(false);
  startNavigation("/products");
  await pass(9000);
  expect(shown()).toBe(true);
  await pass(2000);
  expect(shown()).toBe(false);
});

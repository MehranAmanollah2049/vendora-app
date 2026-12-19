import NProgress from "nprogress";
import { beforeEach, expect, it, vi } from "vitest";

import {
  endNavigation,
  startNavigation,
  startProgress,
  withProgress,
} from "./progress";

const start = vi.spyOn(NProgress, "start");
const done = vi.spyOn(NProgress, "done");
beforeEach(() => {
  endNavigation();
  start.mockClear();
  done.mockClear();
});

it("shows one bar until the last wait is over", async () => {
  const end = startProgress();
  const work = withProgress(Promise.resolve("ok"));
  expect(await work).toBe("ok");
  expect(start).toHaveBeenCalledTimes(1);
  expect(done).not.toHaveBeenCalled();
  end();
  end();
  expect(done).toHaveBeenCalledTimes(1);
  // A second `end` took nothing from the next wait.
  startProgress()();
  expect(start).toHaveBeenCalledTimes(2);
  expect(done).toHaveBeenCalledTimes(2);
});

it("ends when work fails", async () => {
  await expect(withProgress(Promise.reject(new Error("no")))).rejects.toThrow();
  expect(done).toHaveBeenCalledTimes(1);
});

it("follows a navigation to another page only, and gives up on a lost one", () => {
  vi.useFakeTimers();
  startNavigation("/#top");
  expect(start).not.toHaveBeenCalled();
  startNavigation("/products");
  startNavigation("/categories");
  expect(start).toHaveBeenCalledTimes(1);
  endNavigation();
  expect(done).toHaveBeenCalledTimes(1);
  startNavigation("/products");
  vi.advanceTimersByTime(10_000);
  expect(done).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { debounceTaps } from "./debounce-taps";

describe("debounceTaps", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends only the last state of quick taps", () => {
    const tap = debounceTaps<boolean>(500);
    const send = vi.fn();
    tap("a", false, true, send);
    tap("a", true, false, send);
    tap("a", false, true, send);
    vi.advanceTimersByTime(499);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledExactlyOnceWith(true, false);
  });

  it("sends nothing when the taps end where they began", () => {
    const tap = debounceTaps<number>(500);
    const send = vi.fn();
    tap("a", 0, 1, send);
    tap("a", 1, -1, send);
    tap("a", -1, 0, send);
    vi.advanceTimersByTime(500);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps each key apart", () => {
    const tap = debounceTaps<boolean>(500);
    const send = vi.fn();
    tap("a", false, true, send);
    tap("b", true, false, send);
    vi.advanceTimersByTime(500);
    expect(send.mock.calls).toEqual([
      [true, false],
      [false, true],
    ]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { debounceTaps } from "./debounce-taps";

/** A request that ends when the test says. */
function server() {
  const sent: unknown[] = [];
  let end: (ok: boolean) => void = () => {};
  const send = vi.fn((to: unknown) => {
    sent.push(to);
    return new Promise<string>((resolve, reject) => {
      end = (ok) => (ok ? resolve("ok") : reject(new Error("x")));
    });
  });
  return { sent, send, end: (ok = true) => end(ok) };
}

describe("debounceTaps", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends only the last state of quick taps", async () => {
    const tap = debounceTaps<boolean>(500);
    const { sent, send, end } = server();
    const done = vi.fn();
    const calls = { send, done, failed: vi.fn() };
    tap("a", false, true, calls);
    tap("a", true, false, calls);
    tap("a", false, true, calls);
    await vi.advanceTimersByTimeAsync(499);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toEqual([true]);
    end();
    await vi.runAllTimersAsync();
    expect(done).toHaveBeenCalledExactlyOnceWith("ok", true, false);
  });

  it("sends nothing when the taps end where they began", async () => {
    const tap = debounceTaps<number>(500);
    const { send } = server();
    const calls = { send, failed: vi.fn() };
    tap("a", 0, 1, calls);
    tap("a", 1, -1, calls);
    tap("a", -1, 0, calls);
    await vi.runAllTimersAsync();
    expect(send).not.toHaveBeenCalled();
  });

  it("holds taps while a request is out, then sends what is left", async () => {
    const tap = debounceTaps<boolean>(500);
    const { sent, send, end } = server();
    const done = vi.fn();
    const calls = { send, done, failed: vi.fn() };
    tap("a", false, true, calls);
    await vi.advanceTimersByTimeAsync(500);
    tap("a", true, false, calls);
    tap("a", false, true, calls);
    tap("a", true, false, calls);
    await vi.advanceTimersByTimeAsync(500);
    expect(sent).toEqual([true]); // still out
    end();
    await vi.advanceTimersByTimeAsync(0);
    expect(done).not.toHaveBeenCalled(); // taps came after it
    expect(sent).toEqual([true, false]);
    end();
    await vi.runAllTimersAsync();
    expect(done).toHaveBeenCalledExactlyOnceWith("ok", false, true);
  });

  it("sends nothing more when taps during a request end where it went", async () => {
    const tap = debounceTaps<boolean>(500);
    const { sent, send, end } = server();
    const calls = { send, failed: vi.fn() };
    tap("a", false, true, calls);
    await vi.advanceTimersByTimeAsync(500);
    tap("a", true, false, calls);
    tap("a", false, true, calls);
    end();
    await vi.runAllTimersAsync();
    expect(sent).toEqual([true]);
  });

  it("calls failed only when no tap came after the request", async () => {
    const tap = debounceTaps<boolean>(500);
    const { sent, send, end } = server();
    const failed = vi.fn();
    const calls = { send, failed };
    tap("a", false, true, calls);
    await vi.advanceTimersByTimeAsync(500);
    end(false);
    await vi.runAllTimersAsync();
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.any(Error), false);
    expect(sent).toEqual([true]);

    // A tap back while it is out already shows what the server has.
    tap("a", false, true, calls);
    await vi.advanceTimersByTimeAsync(500);
    tap("a", true, false, calls);
    end(false);
    await vi.runAllTimersAsync();
    expect(failed).toHaveBeenCalledOnce();
    expect(sent).toEqual([true, true]);
  });

  it("keeps each key apart", async () => {
    const tap = debounceTaps<boolean>(500);
    const send = vi.fn((_to: boolean, _from: boolean) => Promise.resolve());
    tap("a", false, true, { send, failed: vi.fn() });
    tap("b", true, false, { send, failed: vi.fn() });
    await vi.runAllTimersAsync();
    expect(send.mock.calls).toEqual([
      [true, false],
      [false, true],
    ]);
  });
});

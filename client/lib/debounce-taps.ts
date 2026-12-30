type Calls<T, R> = {
  send: (to: T, from: T) => Promise<R>;
  /** It went through, and no tap came after it: the answer is the truth. */
  done?: (result: R, to: T, from: T) => void;
  /** It failed, and no tap came after it: show `from` again. */
  failed: (error: unknown, from: T) => void;
};

/**
 * For like, vote and heart buttons. The screen follows every tap; the server
 * gets one request per key at a time, with the state the last tap left, once
 * the taps stop for `wait` ms, and none when that is what it already has.
 * Taps while a request is out wait for it, then send what is left. Answers to
 * a request that taps came after are not shown: the screen is newer.
 */
export function debounceTaps<T, R = unknown>(wait = 500) {
  type Entry = {
    /** What the server has. */
    from: T;
    to: T;
    taps: number;
    busy: boolean;
    timer?: ReturnType<typeof setTimeout>;
    calls: Calls<T, R>;
  };
  const entries = new Map<string, Entry>();

  const flush = (key: string, e: Entry) => {
    e.timer = undefined;
    if (e.busy) return;
    if (e.to === e.from) return void entries.delete(key);
    const { from, to, taps, calls } = e;
    e.busy = true;
    calls
      .send(to, from)
      .then(
        (result) => {
          e.from = to;
          if (e.taps === taps) calls.done?.(result, to, from);
        },
        (error: unknown) => {
          if (e.taps !== taps) return;
          e.to = from;
          calls.failed(error, from);
        },
      )
      .finally(() => {
        e.busy = false;
        if (!e.timer) flush(key, e);
      });
  };

  /** `from` is what showed before this tap, `to` what it shows now. */
  return (key: string, from: T, to: T, calls: Calls<T, R>) => {
    const e = entries.get(key) ?? { from, to, taps: 0, busy: false, calls };
    entries.set(key, e);
    clearTimeout(e.timer);
    e.to = to;
    e.calls = calls;
    e.taps += 1;
    e.timer = setTimeout(() => flush(key, e), wait);
  };
}

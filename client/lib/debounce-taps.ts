/**
 * For like, vote and heart buttons: the screen follows every tap, but quick
 * taps send one request, with the state the last tap left, once the taps stop
 * for `wait` ms, and none when they end where they began. One per kind of
 * button, keyed by what is tapped.
 */
export function debounceTaps<T>(wait = 500) {
  const open = new Map<
    string,
    { from: T; timer: ReturnType<typeof setTimeout> }
  >();
  /** `from` is what showed before this tap, `to` what it shows now. */
  return (key: string, from: T, to: T, send: (to: T, from: T) => void) => {
    const burst = open.get(key);
    if (burst) clearTimeout(burst.timer);
    const start = burst ? burst.from : from;
    const timer = setTimeout(() => {
      open.delete(key);
      if (to !== start) send(to, start);
    }, wait);
    open.set(key, { from: start, timer });
  };
}

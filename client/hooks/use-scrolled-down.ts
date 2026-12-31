"use client";

/** Below this, small moves are a hand resting on the wheel, not a scroll. */
const JITTER = 8;

/**
 * A ref that sets `data-down` on its element while the page was last
 * scrolled down, past `offset` pixels from the top. Scrolling up, or back
 * within `offset` of the top, takes it off: the headers fold away while
 * reading on and come back when going back. With `untilEnd`, reaching the
 * page's end takes it off too. Set on the element itself, so a toggle
 * renders nothing (measured 2026-12-31: as state, each one re-rendered
 * every bar, about 50 components, as their animations started).
 */
export function useScrolledDown(offset: number, untilEnd = false) {
  return (node: HTMLElement | null) => {
    if (!node) return;
    let last = window.scrollY;
    let down = node.hasAttribute("data-down");
    let frame = 0;
    const onScroll = () => {
      const y = window.scrollY;
      const end =
        untilEnd &&
        y + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const was = down;
      if (y <= offset || end) down = false;
      else if (Math.abs(y - last) < JITTER) return;
      else down = y > last;
      last = y;
      if (down === was) return;
      // Written in the next frame: a write here would make every scroll
      // handler after this one lay out the page again to read the scroll.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        node.toggleAttribute("data-down", down),
      );
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  };
}

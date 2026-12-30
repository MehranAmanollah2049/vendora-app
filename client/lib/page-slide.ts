import { addTransitionType, startTransition } from "react";

/**
 * Native-app page changes on phones (PRD §14.4): a new page slides in over
 * the current one, back slides it off again, and the page can be swiped
 * back. Only the browser's snapshots of the two pages move (View
 * Transitions, on the compositor): the router navigates as before, with no
 * extra renders or requests. Mounted by `components/page-slide.tsx`.
 */

const PHONE = "(width < 768px)";
const MOTION = `${PHONE} and (prefers-reduced-motion: no-preference)`;
// The same length and curve as the CSS slides in globals.css.
const DURATION = 380;
const EASING = "cubic-bezier(0.32, 0.72, 0, 1)";
const OLD = "::view-transition-old(root)";
const NEW = "::view-transition-new(root)";
/** Sideways travel before a touch counts as a swipe. */
const SLOP = 10;

/** The page on screen, as `usePathname()` gave it. */
let shownPath = "";
/** Resolves the running slide's update once the router has drawn the page. */
let onCommit: (() => void) | null = null;
/** One of our own slides (back or swipe) is running. */
let sliding = false;
let replaying = false;
/** Each history entry's scroll when it was left, to come back to it. */
const scrolls = new Map<string, number>();

const matches = (query: string) => window.matchMedia(query).matches;
const sign = () => (document.dir === "rtl" ? -1 : 1);
const entryKey = () => window.navigation?.currentEntry?.key;
const hasTabBar = () =>
  !!document.querySelector("[data-tab-bar]")?.checkVisibility();

/** Coming from a page without the tab bar, the next page's bar is drawn as
 * part of that page (globals.css), so it moves with it: under the page that
 * slides off, or in with the page that slides in. Read at the snapshots
 * only, so it is cleared once they are taken. */
function bareFrom() {
  if (!hasTabBar()) document.documentElement.dataset.slideBare = "";
}
const clearBare = () => delete document.documentElement.dataset.slideBare;

/** The router drew `pathname` (a layout effect, before the paint). */
export function committed(pathname: string) {
  shownPath = pathname;
  onCommit?.();
  onCommit = null;
  setTimeout(clearBare, DURATION);
}

/** Notes this page's scroll as it is left for another one. */
function leave() {
  const key = entryKey();
  if (key) scrolls.set(key, window.scrollY);
}

/** `transitionTypes` for a `router.push` or `replace` to another page. */
export function pushTypes(otherPage: boolean): string[] | undefined {
  if (!otherPage) return undefined;
  leave();
  if (!matches(MOTION)) return undefined;
  bareFrom();
  return ["page-forward"];
}

/** A link the router took (it cancels the browser's own load) slides in;
 * a back arrow's (`data-back`) slides back. Runs on window, after React's click
 * handling on the document: React keeps a type only while that navigation is
 * pending, so a back arrow that went back in history adds nothing here (its
 * `popstate` slides). */
export function onClick(e: MouseEvent) {
  const link = e.target instanceof Element && e.target.closest("a[href]");
  if (
    !e.defaultPrevented ||
    !(link instanceof HTMLAnchorElement) ||
    link.pathname === shownPath
  )
    return;
  leave();
  if (!matches(MOTION)) return;
  bareFrom();
  const type = link.hasAttribute("data-back") ? "page-back" : "page-forward";
  startTransition(() => addTransitionType(type));
}

/** Starts a slide of our own: the browser snapshots this page, `update` lets
 * the router draw the next one, and the snapshots move. */
function slide(type: string, update: () => void, scrollTo?: number) {
  sliding = true;
  bareFrom();
  const transition = document.startViewTransition({
    update: () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 3000);
        onCommit = () => {
          clearTimeout(timer);
          if (scrollTo !== undefined) window.scrollTo(0, scrollTo);
          resolve();
        };
        update();
      }),
    types: [type],
  });
  void transition.finished.finally(() => {
    sliding = false;
    onCommit = null;
    clearBare();
  });
  return transition;
}

/** Browser back, the system back gesture and the app's back arrows. React
 * doesn't animate a `popstate` (it draws it at once for the browser's scroll
 * restore), so this (a capture listener, ahead of the router's) holds the
 * event, snapshots this page first, then hands the event on and restores
 * the page before's scroll itself: the browser's own restore lands on this
 * page, not that one. */
export function onPopState(e: PopStateEvent) {
  const key = entryKey();
  if (
    replaying ||
    sliding ||
    !key ||
    e.hasUAVisualTransition ||
    location.pathname === shownPath ||
    !document.startViewTransition ||
    !matches(MOTION)
  )
    return;
  e.stopImmediatePropagation();
  sliding = true;
  const fromY = window.scrollY;
  const toY = scrolls.get(key) ?? 0;
  requestAnimationFrame(() => {
    window.scrollTo(0, fromY);
    slide(
      "page-back",
      () => {
        replaying = true;
        window.dispatchEvent(new PopStateEvent("popstate", { state: e.state }));
        replaying = false;
      },
      toY,
    );
  });
}

/** The swipe at progress `p` (0 = this page, 1 = the page before), as the
 * CSS back slide: this page moves off to the end side over the page before,
 * which comes in from 30% behind and a 10% shade. */
function frames(p: number) {
  const s = sign();
  return {
    top: { transform: `translateX(${s * 100 * p}vw)` },
    under: {
      transform: `translateX(${s * -30 * (1 - p)}%)`,
      opacity: 0.9 + 0.1 * p,
    },
  };
}

/** A swipe starts only on plain page: never in a field, a sheet, an image
 * slider or the map (marked `data-no-swipe` where they are built), nor on
 * anything else that handles sideways drags itself: content wider than its
 * box (snap rows, carousels) or `touch-action` without sideways panning
 * (the price chart's scrubbing). */
function isSafe(target: Element) {
  const page = target.closest(".page-slide");
  if (
    !page ||
    target.closest(
      "input:not([type=radio], [type=checkbox]), textarea, select, [contenteditable], [role=slider], [role=dialog], .leaflet-container, [data-no-swipe]",
    )
  )
    return false;
  for (
    let el: Element | null = target;
    el && el !== page;
    el = el.parentElement
  ) {
    const { overflowX, touchAction } = getComputedStyle(el);
    if (touchAction === "none" || touchAction === "pan-y") return false;
    if (overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1)
      return false;
  }
  return true;
}

/** The page before, when going back stays in the app and changes page. */
function canSwipeBack() {
  const nav = window.navigation;
  // shortcut: no swipe without the Navigation API (Safari < 26.2); the back
  // arrow still slides. Add a history-depth counter if that matters.
  if (!nav?.canGoBack || !nav.currentEntry) return false;
  const before = nav.entries()[nav.currentEntry.index - 1]?.url;
  return !!before && new URL(before).pathname !== location.pathname;
}

/** iOS-style swipe back from anywhere safe on the page: the page follows the
 * finger 1:1 with the page before under it, and a flick or a drag past
 * halfway finishes it. Going back starts with the drag (so the page before
 * can show); letting go early goes forward again under the snapshots, so
 * nothing flashes. Taps and scrolls cost nothing: the checks run only once
 * a touch moves sideways. */
export function onTouchStart(event: TouchEvent) {
  const touch = event.touches[0];
  const target = event.target;
  if (
    sliding ||
    event.touches.length > 1 ||
    !touch ||
    !(target instanceof Element) ||
    !document.startViewTransition ||
    !matches(PHONE)
  )
    return;
  const s = sign();
  const width = window.innerWidth;
  // Outside an installed app the browser owns the edge swipe itself.
  const edge = s === 1 ? touch.clientX : width - touch.clientX;
  if (edge < 24 && !matches("(display-mode: standalone)")) return;

  const html = document.documentElement;
  const x0 = touch.clientX;
  const y0 = touch.clientY;
  let engaged = false;
  let p = 0;
  // Recent moves, for the release speed.
  let samples: { x: number; t: number }[] = [];
  let anims: Animation[] | null = null;
  let hold: Animation | null = null;
  let letGo: { done: boolean; speed: number } | null = null;
  // What moves: the two pages, and this page's tab bar when the page before
  // has none (it is a layer of its own then, so it is moved along).
  const layers: [string, "top" | "under"][] = [
    [OLD, "top"],
    [NEW, "under"],
  ];
  const animate = (
    from: number,
    to: number,
    timing: KeyframeAnimationOptions,
  ) => {
    const a = frames(from);
    const b = frames(to);
    return layers.map(([pseudoElement, layer]) =>
      html.animate([a[layer], b[layer]], { ...timing, pseudoElement }),
    );
  };

  const scrub = () => anims?.forEach((a) => (a.currentTime = p * DURATION));

  // The rest of the way from `p`: as fast as the flick, at most the slide.
  const settle = ({ done, speed }: { done: boolean; speed: number }) => {
    if (!anims) return;
    const to = done ? 1 : 0;
    const left = Math.abs(to - p) * width;
    const flick =
      Math.abs(speed) > 0.3 ? (left / Math.abs(speed)) * 1.6 : Infinity;
    const timing = {
      duration: Math.max(140, Math.min(DURATION * (left / width) + 80, flick)),
      easing: EASING,
      fill: "forwards",
    } as const;
    anims.forEach((anim) => anim.cancel());
    const moves = animate(p, to, timing);
    void Promise.all(moves.map((m) => m.finished)).then(() => {
      if (done) return hold?.cancel();
      // Back to this page under the snapshots, then end on it.
      onCommit = () => hold?.cancel();
      history.forward();
    });
  };

  const begin = () => {
    const hadTabBar = hasTabBar();
    const transition = slide("page-swipe", () => history.back());
    void transition.ready.then(() => {
      if (hadTabBar && !hasTabBar())
        layers.push(["::view-transition-old(tab-bar)", "top"]);
      anims = animate(0, 1, { duration: DURATION, fill: "both" });
      // A paused animation keeps the transition open until we end it.
      hold = html.animate([{ opacity: 1 }, { opacity: 1 }], {
        duration: 1,
        pseudoElement: "::view-transition-group(root)",
      });
      [...anims, hold].forEach((anim) => anim.pause());
      scrub();
      if (letGo) settle(letGo);
    });
  };

  let checked = false;
  const move = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    const dx = (t.clientX - x0) * s;
    const dy = t.clientY - y0;
    if (!engaged) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      // A scroll, a swipe the other way, or a touch on something of its own.
      if (dx <= Math.abs(dy) * 1.5) return stop();
      if (!checked) {
        checked = true;
        if (!canSwipeBack() || !isSafe(target)) return stop();
      }
      if (e.cancelable) e.preventDefault();
      if (dx < SLOP) return;
      engaged = true;
      begin();
    }
    if (e.cancelable) e.preventDefault();
    p = Math.min(1, Math.max(0, (dx - SLOP) / (width - SLOP)));
    samples = [
      ...samples.filter((m) => e.timeStamp - m.t < 100),
      { x: t.clientX, t: e.timeStamp },
    ];
    scrub();
  };

  const up = (e: TouchEvent) => {
    stop();
    if (!engaged) return;
    const first = samples[0];
    const last = samples.at(-1);
    const speed =
      first && last && last.t > first.t
        ? ((last.x - first.x) * s) / (last.t - first.t)
        : 0;
    // Where the page would coast to in a short while decides it.
    const done = e.type === "touchend" && p + (speed * 150) / width > 0.5;
    letGo = { done, speed };
    settle(letGo);
  };

  // Listened on the touch's own target: once the page under it changes, the
  // target leaves the DOM and its events no longer reach the document.
  // (HTMLElement for the event types; an SVG target has them too.)
  const on = target as HTMLElement;
  const stop = () => {
    on.removeEventListener("touchmove", move);
    on.removeEventListener("touchend", up);
    on.removeEventListener("touchcancel", up);
  };
  on.addEventListener("touchmove", move, { passive: false });
  on.addEventListener("touchend", up);
  on.addEventListener("touchcancel", up);
}

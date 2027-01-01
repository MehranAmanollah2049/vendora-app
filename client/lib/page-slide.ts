/**
 * Native-app page changes on phones (PRD §14.4): a new page slides in over
 * the current one, back slides it off again, and every page can be swiped
 * back. Only the browser's snapshots of the two pages move (View
 * Transitions, on the compositor): the router navigates as before, with no
 * extra renders or requests. Mounted by `components/page-slide.tsx`.
 *
 * React's `<ViewTransition>` slides exactly the commit that changes the
 * page (the component turns it on for that render only), whatever started
 * it: a link, `router.push`, a back arrow or the browser's back. Which way
 * is the `data-slide` attribute on <html>, set here as the page is drawn
 * and read by globals.css. The swipe runs its own transition, driven by the
 * finger.
 */

export const PHONE = "(width < 768px)";
export const MOTION = `${PHONE} and (prefers-reduced-motion: no-preference)`;
// One length and curve for every slide, in and out (globals.css too).
const DURATION = 420;
const OLD = "::view-transition-old(root)";
const NEW = "::view-transition-new(root)";
/** Sideways travel before a touch counts as a swipe. */
const SLOP = 10;

/** The page on screen, as `usePathname()` gave it. */
let shownPath = "";
/** Which way the next page change slides. */
let goingBack = false;
let shownIndex: number | undefined;
let tabBarShown = false;
/** Resolves the running slide's update once the router has drawn the page. */
let onCommit: (() => void) | null = null;
/** One of our own slides (back or swipe) is running. */
let sliding = false;
let replaying = false;
/** A back navigation: its page goes back to its scroll as it is drawn. */
let restoreOnCommit = false;
/** Each history entry's scroll, to put a page back where it was: on phones
 * the browser's own restore is off (it would land on the page being left,
 * then keep moving the next one as it grows). */
const scrolls = new Map<string, number>();

const matches = (query: string) => window.matchMedia(query).matches;

/** Slides also need the Navigation API (Safari 26.2+): without it a back
 * can't be told from a forward nor a page's scroll put back, and a slide
 * jumps over the black backdrop (iOS 18, 2027-01-01). Plain page changes
 * there. */
export const hasNavigation = () => "navigation" in window;
export const canSlide = () => hasNavigation() && matches(MOTION);
const sign = () => (document.dir === "rtl" ? -1 : 1);
const entryKey = () => window.navigation?.currentEntry?.key;
const hasTabBar = () =>
  !!document.querySelector("[data-tab-bar]")?.checkVisibility();
const html = () => document.documentElement;

/** Coming from a page without the tab bar, the next page's bar is drawn as
 * part of that page (globals.css), so it moves with it: under the page that
 * slides off, or in with the page that slides in. Only the snapshots read
 * it, so it is cleared once they are taken. */
function bare(on: boolean) {
  if (on) html().dataset.slideBare = "";
  else delete html().dataset.slideBare;
}

function restoreScroll() {
  const key = entryKey();
  const y = key === undefined ? undefined : scrolls.get(key);
  if (y !== undefined) window.scrollTo(0, y);
}

export function onScroll() {
  const key = entryKey();
  // Not while the address is ahead of the page on screen (going back): the
  // old page's scroll would land on the entry of the page before.
  if (key && !sliding && location.pathname === shownPath)
    scrolls.set(key, window.scrollY);
}

/** A slide the browser hasn't taken its pictures for yet. An urgent React
 * update in that frame or two (a countdown's tick, a slider's autoplay,
 * data arriving) makes React drop the slide and jump, so those wait. */
let starting: Promise<void> | null = null;
let latest: ViewTransition | null = null;
const noop = () => {};

/** Runs `notify` now, or once the starting slide has its pictures: for
 * stores that change by themselves (timers, sockets, the network). */
export function afterSlideStarts(notify: () => void) {
  if (starting) void starting.then(notify);
  else notify();
}

/** Notes every view transition as it starts (React's and the swipe's),
 * until its pictures are taken. Returns the undo. */
export function watchTransitions() {
  const start = document.startViewTransition;
  if (!start) return noop;
  document.startViewTransition = (
    options?: Parameters<typeof start>[0],
  ): ViewTransition => {
    // Taken before the pictures are: globals.css drops the tab bar's glass
    // until the slide ends (Safari paints it as a square).
    html().dataset.snapshot = "";
    const transition = start.call(document, options);
    const ready: Promise<void> = transition.ready.then(noop, noop).then(() => {
      if (starting === ready) starting = null;
    });
    starting = ready;
    latest = transition;
    void transition.finished.finally(() => {
      if (latest === transition) delete html().dataset.snapshot;
    });
    return transition;
  };
  return () => {
    document.startViewTransition = start;
  };
}

const shownListeners = new Set<() => void>();

/** The page on screen, as a store for `useSyncExternalStore`. */
export const shownPage = {
  subscribe(listener: () => void) {
    shownListeners.add(listener);
    return () => shownListeners.delete(listener);
  },
  get: () => shownPath,
};

/** The router drew `pathname`: a layout effect, so before the new page's
 * snapshot. */
export function committed(pathname: string) {
  const first = !shownPath;
  shownPath = pathname;
  shownListeners.forEach((listener) => listener());
  shownIndex = window.navigation?.currentEntry?.index;
  if (!sliding && !first) {
    html().dataset.slide = goingBack ? "back" : "forward";
    bare(!tabBarShown);
  }
  goingBack = false;
  tabBarShown = hasTabBar();
  if (restoreOnCommit) restoreScroll();
  restoreOnCommit = false;
  onCommit?.();
  onCommit = null;
  setTimeout(() => bare(false), DURATION);
}

/** A back arrow that goes to the page above, not back in history: it
 * still slides back. */
export function markBack() {
  goingBack = true;
}

/** Starts a slide of our own: the browser snapshots this page, `update`
 * lets the router draw the next one, which goes back to its scroll, and
 * the snapshots move. */
function slide(update: () => void) {
  sliding = true;
  html().dataset.slide = "swipe";
  bare(!hasTabBar());
  const transition = document.startViewTransition({
    update: () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 3000);
        onCommit = () => {
          clearTimeout(timer);
          restoreScroll();
          resolve();
        };
        update();
      }),
  });
  // Never left open: a lost touch would otherwise block every later slide.
  const limit = setTimeout(() => transition.skipTransition(), 5000);
  void transition.finished.finally(() => {
    clearTimeout(limit);
    sliding = false;
    onCommit = null;
    bare(false);
    onScroll();
  });
  return transition;
}

/** Browser back (or forward), the system back gesture and the app's back
 * arrows. React draws a `popstate` at once, inside the event, with no
 * slide; so this capture listener, ahead of the router's, holds the event
 * and hands it on a frame later, outside it. React then draws the page in
 * the background, as it does a link, and slides it in from its real
 * snapshots with no frozen frame. Changes that stay on the page (filters,
 * stories) only get their scroll back. */
export function onPopState(e: PopStateEvent) {
  if (replaying || sliding || !canSlide()) return;
  if (location.pathname === shownPath || e.hasUAVisualTransition) {
    requestAnimationFrame(restoreScroll);
    return;
  }
  e.stopImmediatePropagation();
  const index = window.navigation?.currentEntry?.index;
  const back =
    index === undefined || shownIndex === undefined || index < shownIndex;
  requestAnimationFrame(() => {
    goingBack = back;
    restoreOnCommit = true;
    replaying = true;
    window.dispatchEvent(new PopStateEvent("popstate", { state: e.state }));
    replaying = false;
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
      transform: `translateX(${s * -30 * (1 - p)}vw)`,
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
    !matches(PHONE) ||
    !canSwipeBack()
  )
    return;
  const s = sign();
  const width = window.innerWidth;
  // Outside an installed app the browser owns the edge swipe itself.
  const edge = s === 1 ? touch.clientX : width - touch.clientX;
  if (edge < 24 && !matches("(display-mode: standalone)")) return;

  const root = html();
  const x0 = touch.clientX;
  const y0 = touch.clientY;
  let engaged = false;
  let checked = false;
  let ended = false;
  let seen: TouchEvent | null = null;
  let p = 0;
  // Where the page is drawn: it glides to `p` (see `follow`).
  let shown = 0;
  let startedAt = 0;
  let frame = 0;
  let lastFrame = 0;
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
      root.animate([a[layer], b[layer]], { ...timing, pseudoElement }),
    );
  };
  // Drawn once a frame, not on every touch event. The slide can only start
  // once the browser has its pictures and the router has drawn the page
  // before, by which time the finger is ahead: the page glides up to it
  // instead of jumping, then follows it about a frame behind, which also
  // smooths touch events that come slower than the screen draws.
  const follow = (now: number) => {
    frame = 0;
    if (!anims || letGo) return;
    const dt = lastFrame ? Math.min(now - lastFrame, 50) : 16;
    lastFrame = now;
    startedAt ||= now;
    // Gentle while it catches up, tight (6ms) after its first 150ms.
    const halfLife = 6 + 18 * Math.max(0, 1 - (now - startedAt) / 150);
    shown += (p - shown) * (1 - 0.5 ** (dt / halfLife));
    if (Math.abs(p - shown) * width < 0.5) shown = p;
    anims.forEach((a) => (a.currentTime = shown * DURATION));
    if (shown !== p) frame = requestAnimationFrame(follow);
    else lastFrame = 0;
  };
  const scrub = () => {
    if (anims && !frame && !letGo) frame = requestAnimationFrame(follow);
  };

  // The rest of the way, as smooth as the back arrow's slide: it leaves at
  // the finger's speed and eases out the same way; the whole width takes the
  // slide's time, less takes less, and a flick keeps its speed.
  const settle = ({ done, speed }: { done: boolean; speed: number }) => {
    if (!anims) return;
    cancelAnimationFrame(frame);
    const to = done ? 1 : 0;
    const left = Math.abs(to - shown) * width;
    // px/ms toward where it goes.
    const v = Math.max(0, done ? speed : -speed);
    const duration = Math.max(
      200,
      Math.min(
        DURATION,
        DURATION * (left / width) + 120,
        v > 0 ? (3 * left) / v : Infinity,
      ),
    );
    // The curve's first slope (y1 / x1) is that speed, in its own units.
    const slope = left > 0 ? (v * duration) / left : 0;
    const easing = `cubic-bezier(0.3, ${Math.min(1, 0.3 * slope).toFixed(3)}, 0.25, 1)`;
    anims.forEach((anim) => anim.cancel());
    const moves = animate(shown, to, { duration, easing, fill: "both" });
    anims = moves;
    void Promise.all(moves.map((m) => m.finished)).then(() => {
      if (done) return hold?.cancel();
      // Back to this page under the snapshots, then end on it.
      onCommit = () => {
        restoreScroll();
        hold?.cancel();
      };
      history.forward();
    }, noop); // cancelled: the transition ended first
  };

  const begin = () => {
    const hadTabBar = hasTabBar();
    const transition = slide(() => history.back());
    // However it ends (also cut short by another slide), the gesture ends
    // with it: held frames left on these layers would run into the next
    // slide (a jump), and the paused hold would keep that one open (frozen).
    void transition.finished.finally(() => {
      stop();
      cancelAnimationFrame(frame);
      anims?.forEach((anim) => anim.cancel());
      hold?.cancel();
      anims = null;
      hold = null;
    });
    void transition.ready.then(() => {
      if (hadTabBar && !hasTabBar())
        layers.push(["::view-transition-old(tab-bar)", "top"]);
      anims = animate(0, 1, { duration: DURATION, fill: "both" });
      // A paused animation keeps the transition open until we end it.
      hold = root.animate([{ opacity: 1 }, { opacity: 1 }], {
        duration: 1,
        pseudoElement: "::view-transition-group(root)",
      });
      [...anims, hold].forEach((anim) => anim.pause());
      scrub();
      if (letGo) settle(letGo);
    }, noop); // skipped before it showed: nothing to move
  };

  const move = (e: TouchEvent) => {
    const t = e.touches[0];
    // Once per move: it reaches the target and then window.
    if (!t || ended || e === seen) return;
    seen = e;
    const dx = (t.clientX - x0) * s;
    const dy = t.clientY - y0;
    if (!engaged) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      // A scroll, a swipe the other way, or a touch on something of its own.
      if (dx <= Math.abs(dy) * 1.5) return stop();
      if (!checked) {
        checked = true;
        if (!isSafe(target)) return stop();
      }
      if (e.cancelable && e.currentTarget === el) e.preventDefault();
      if (dx < SLOP) return;
      engaged = true;
      begin();
    }
    if (e.cancelable && e.currentTarget === el) e.preventDefault();
    p = Math.min(1, Math.max(0, (dx - SLOP) / (width - SLOP)));
    samples = [
      ...samples.filter((m) => e.timeStamp - m.t < 100),
      { x: t.clientX, t: e.timeStamp },
    ];
    scrub();
  };

  const up = (e: TouchEvent) => {
    if (ended) return;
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

  // Heard on the touch's own target, the only listener that may hold a
  // scroll back (and only until the touch shows its direction); once the
  // page under it changes the target leaves the DOM and its events no
  // longer bubble. Also on window, passive, where some browsers (DevTools'
  // touch emulation) send them instead. Typed as elements for the touch
  // event types, which an SVG target and window have too.
  const [el, win] = [target, window] as unknown as HTMLElement[];
  const stop = () => {
    ended = true;
    for (const node of [el, win]) {
      node.removeEventListener("touchmove", move);
      node.removeEventListener("touchend", up);
      node.removeEventListener("touchcancel", up);
    }
  };
  el.addEventListener("touchmove", move, { passive: false });
  win.addEventListener("touchmove", move, { passive: true });
  for (const node of [el, win]) {
    node.addEventListener("touchend", up);
    node.addEventListener("touchcancel", up);
  }
}

import NProgress from "nprogress";

NProgress.configure({
  showSpinner: false,
  template: '<div class="bar"></div>',
  barSelector: ".bar",
});

// NProgress adds and removes the bar. Its own steps are visible jumps, so the
// moves are two transitions instead: one long glide, and one to the end.
const GLIDE =
  "transition:transform 10s cubic-bezier(.06,.5,.1,1);transform:translate3d(-5%,0,0)";
const FINISH_MS = 450;
const LEAVE_MS = 150;
/** An answer sooner than this needs no bar. */
const PATIENCE_MS = 100;

let waits = 0;
let showing: ReturnType<typeof setTimeout> | undefined;
/** When the bar before this one is gone. */
let free = 0;

const findBar = () => document.querySelector<HTMLElement>("#nprogress .bar");

function show() {
  NProgress.render(true);
  const bar = findBar()!;
  // Its start has to be on screen before it can move from there.
  void bar.offsetWidth;
  bar.style.cssText = GLIDE;
}

function finish() {
  clearTimeout(showing);
  const bar = findBar();
  if (!bar) return;
  bar.style.cssText = `transition:transform ${FINISH_MS}ms cubic-bezier(.35,0,.25,1);transform:translate3d(0,0,0)`;
  const box = bar.parentElement!;
  box.style.cssText = `transition:translate ${LEAVE_MS}ms ease-in ${FINISH_MS}ms;translate:0 -14px`;
  free = Date.now() + FINISH_MS + LEAVE_MS;
  setTimeout(NProgress.remove, FINISH_MS + LEAVE_MS);
}

/** Shows the bar at the top of the page until the function it returns is
 * called. For any wait the screen itself doesn't show: no skeleton, no
 * spinner (PRD §14.1). Several waits share the one bar. */
export function startProgress(): () => void {
  waits += 1;
  if (waits === 1) {
    showing = setTimeout(show, Math.max(PATIENCE_MS, free - Date.now()));
  }
  let waiting = true;
  return () => {
    if (!waiting) return;
    waiting = false;
    waits -= 1;
    if (waits === 0) finish();
  };
}

export function withProgress<T>(work: Promise<T>): Promise<T> {
  return work.finally(startProgress());
}

/** Draws the same bar before any other script has loaded. */
export const FIRST_LOAD_SCRIPT = `(function(){var p=document.createElement("div"),b=document.createElement("div");p.id="nprogress";b.className="bar";b.style.transform="translate3d(-100%,0,0)";p.append(b);document.documentElement.append(p);b.offsetWidth;b.style.cssText="${GLIDE}"})()`;

/** Ends the bar of `FIRST_LOAD_SCRIPT`. */
export const endFirstLoad = takeOver();

function takeOver(): () => void {
  if (typeof document === "undefined" || !findBar()) return () => undefined;
  const end = startProgress();
  clearTimeout(showing);
  return end;
}

/** A page that never comes (it led back to this one) ends the bar anyway. */
const GIVE_UP_MS = 10_000;
let endCurrent: (() => void) | undefined;

/** Back and Forward come from the cache, and the address has already changed
 * by now: like a jump within the page, they show nothing. */
export function startNavigation(url: string) {
  const to = new URL(url, window.location.href);
  const { pathname, search } = window.location;
  if (to.pathname === pathname && to.search === search) return;
  const end = startProgress();
  endCurrent?.();
  endCurrent = end;
  setTimeout(end, GIVE_UP_MS);
}

export function endNavigation() {
  endCurrent?.();
  endCurrent = undefined;
}

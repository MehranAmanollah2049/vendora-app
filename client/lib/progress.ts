import NProgress from "nprogress";

NProgress.configure({
  showSpinner: false,
  template: '<div class="bar"></div>',
  barSelector: ".bar",
});

let waits = 0;

/** Shows the bar at the top of the page until the function it returns is
 * called. For any wait the screen itself doesn't show: no skeleton, no
 * spinner (PRD §14.1). Several waits share the one bar. */
export function startProgress(): () => void {
  waits += 1;
  if (waits === 1) NProgress.start();
  let waiting = true;
  return () => {
    if (!waiting) return;
    waiting = false;
    waits -= 1;
    if (waits === 0) NProgress.done();
  };
}

export function withProgress<T>(work: Promise<T>): Promise<T> {
  return work.finally(startProgress());
}

/** Draws the bar before any other script has loaded, under NProgress's own id:
 * it takes over this one. */
export const FIRST_LOAD_SCRIPT =
  '(function(){var p=document.createElement("div"),b=document.createElement("div");p.id="nprogress";b.className="bar";b.style.transform="translate3d(-100%,0,0)";p.append(b);document.documentElement.append(p);b.offsetWidth;b.style.cssText="transition:transform 10s cubic-bezier(.1,.7,.1,1);transform:translate3d(-15%,0,0)"})()';

/** Ends the bar of `FIRST_LOAD_SCRIPT`. */
export const endFirstLoad = takeOver();

function takeOver(): () => void {
  if (
    typeof document === "undefined" ||
    !document.getElementById("nprogress")
  ) {
    return () => undefined;
  }
  NProgress.status = 0.85;
  return startProgress();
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

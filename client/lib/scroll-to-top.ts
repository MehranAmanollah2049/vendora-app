/** Back to the top of the page, or of `part` when that has been scrolled
 * past; gliding unless motion is reduced. */
export function scrollToTop(part?: HTMLElement | null) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior = reduce ? "auto" : "smooth";
  if (!part) window.scrollTo({ top: 0, behavior });
  else if (part.getBoundingClientRect().top < 0) {
    part.scrollIntoView({ behavior });
  }
}

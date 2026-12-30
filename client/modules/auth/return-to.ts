import { stripLocale } from "~/i18n/routing";

const FALLBACK = "/";

/** Signed-in people have no business here; never send anyone back to them. */
export const AUTH_PAGES = [
  "/login",
  "/signup",
  "/sign-in-code",
  "/forgot-password",
];

/**
 * Where to go after sign-in, without its locale prefix: the router adds the
 * current one, so switching language on the way keeps it. Only a same-site
 * path is followed (`/cart`, not `//evil.com`), so a crafted link can't send
 * someone to another site.
 */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value?.startsWith("/")) return FALLBACK;
  const path = stripLocale(value);
  // Browsers treat a backslash like a slash ("/\evil.com"), and control
  // characters can hide one.
  if (path.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(path)) {
    return FALLBACK;
  }
  const isAuthPage = AUTH_PAGES.includes(path.split(/[?#]/)[0]!);
  return isAuthPage ? FALLBACK : path;
}

/** `path`, carrying where the person was going. */
export function withReturnTo(path: string, returnTo: string): string {
  return returnTo === FALLBACK
    ? path
    : `${path}?returnTo=${encodeURIComponent(returnTo)}`;
}

/** Where the person is now, for a `returnTo`. Read when they tap, not from
 * the router: a hook would re-render every button on the page whenever the
 * URL changes, as when a story opens (owner: best performance). */
export function here(): string {
  return stripLocale(window.location.pathname) + window.location.search;
}

// next-intl locale routing plus optimistic auth redirects (PRD §13.2). This
// never decodes or trusts a token: the server decides on every request, and
// GET /me is the real check.
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";

import { localePath, routing, stripLocale } from "./i18n/routing";
import {
  AUTH_PAGES,
  safeReturnTo,
  withReturnTo,
} from "./modules/auth/return-to";

const localeRouting = createMiddleware(routing);

// Over plain http (local dev) the server drops the __Host- prefix.
const ACCESS_COOKIES = ["__Host-access_token", "access_token"];
// The refresh cookie is scoped to /api/v1/auth, so pages never see it. The
// CSRF cookie lives exactly as long as the session and is sent everywhere,
// so it stands in as "a session may still be refreshable".
const SESSION_COOKIES = [...ACCESS_COOKIES, "csrf_token"];

// Every panel page, `/account` included: a guest tapping the Account tab goes
// straight to sign-in (owner, 2026-12-25).
const PRIVATE = /^\/(account|seller|admin|checkout)(\/|$)/;

export default function proxy(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const path = stripLocale(pathname);
  const locale =
    routing.locales.find((l) => pathname.split("/")[1] === l) ??
    routing.defaultLocale;
  const has = (names: string[]) => names.some((n) => request.cookies.has(n));
  const redirect = (to: string) =>
    NextResponse.redirect(new URL(localePath(locale, to), request.url));

  if (PRIVATE.test(path) && !has(SESSION_COOKIES)) {
    return redirect(withReturnTo("/login", path + search));
  }
  // Signed-in people may ask for a reset link too: "Link expired" offers one.
  if (
    AUTH_PAGES.includes(path) &&
    path !== "/forgot-password" &&
    has(ACCESS_COOKIES)
  ) {
    return redirect(safeReturnTo(searchParams.get("returnTo")));
  }
  return localeRouting(request);
}

export const config = {
  // Pages only: never the API rewrite, Next internals, files or the
  // generated app icon (`/apple-icon` has no extension).
  matcher: ["/((?!api/|_next/|_vercel/|apple-icon|.*\\..*).*)"],
};

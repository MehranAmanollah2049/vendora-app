// next-intl locale routing (PRD §13.2). The optimistic auth redirects join
// here with the auth pages (task 1A.3).
import createMiddleware from "next-intl/middleware";

import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Pages only: never the API rewrite, Next internals, files or the
  // generated app icon (`/apple-icon` has no extension).
  matcher: ["/((?!api/|_next/|_vercel/|apple-icon|.*\\..*).*)"],
};

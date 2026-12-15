// next-intl locale routing (PRD §13.2). The optimistic auth redirects join
// here with the auth pages (task 1A.3).
import createMiddleware from "next-intl/middleware";

import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Pages only: never the API rewrite, Next internals or files.
  matcher: ["/((?!api/|_next/|_vercel/|.*\\..*).*)"],
};

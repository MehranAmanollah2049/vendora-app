import type { Response } from "express";

/** Vercel's CDN answers for a minute, then refreshes behind the scenes; one
 * copy per language. Call it last, so an error is never cached. */
export function cachePublicly(res: Response): Response {
  return res
    .vary("Accept-Language")
    .set(
      "Cache-Control",
      "public, max-age=0, s-maxage=60, stale-while-revalidate=600",
    );
}

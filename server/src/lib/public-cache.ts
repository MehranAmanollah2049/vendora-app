import type { Response } from "express";

/** Vercel's CDN answers for a minute, then refreshes behind the scenes; one
 * copy per language. Call it last, so an error is never cached. `until`: when
 * the answer stops being true, if that is sooner (an ISO time). */
export function cachePublicly(
  res: Response,
  until: string | null = null,
): Response {
  const left = until ? Math.ceil((Date.parse(until) - Date.now()) / 1000) : 60;
  const seconds = Math.max(0, Math.min(60, left));
  return res
    .vary("Accept-Language")
    .set(
      "Cache-Control",
      `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=600`,
    );
}

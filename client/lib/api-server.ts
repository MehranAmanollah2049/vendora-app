import { notFound } from "next/navigation";

import type { Locale } from "~/i18n/routing";

import { API_BASE } from "./api-client";

/** How long a storefront page and its data are reused, in seconds. */
const REVALIDATE = 60;

/**
 * Public data for a page rendered on the server (PRD §13.1), straight from
 * `API_URL`. `undefined` when the API can't answer (a build without one, an
 * outage): the page then shows its skeleton and the browser asks again. What
 * the API doesn't have (404) is the "not found" page.
 */
export async function fetchPublic<T>(
  path: string,
  locale: Locale,
): Promise<T | undefined> {
  return (await fetchPublicEnvelope<{ data: T }>(path, locale))?.data;
}

/** The same with the whole answer: a list's `data` and `meta`. */
export async function fetchPublicEnvelope<T>(
  path: string,
  locale: Locale,
): Promise<T | undefined> {
  let res: Response;
  try {
    res = await fetch(new URL(API_BASE + path, process.env.API_URL), {
      headers: { Accept: "application/json", "Accept-Language": locale },
      next: { revalidate: REVALIDATE },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return (await res.json()) as T;
  } catch {
    return undefined;
  }
  if (res.status === 404) notFound();
  return undefined;
}

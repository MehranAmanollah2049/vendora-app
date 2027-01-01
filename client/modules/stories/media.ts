import type { Story } from "./types";

/** What Chrome and Android report (Network Information API); Safari has none. */
type Connection = {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
};

/** Under this a 720p story (about 1.6 Mbit/s with its sound) can't keep up
 * with room to spare. */
const FAST_MBPS = 3;

/** A 720p story stalled: the rest of the visit plays 480p. */
let stalled = false;
export const markStalled = () => {
  stalled = true;
};

/** Each story keeps the copy it was given first, so the viewer, the preload
 * and a later render all load the same file. */
const chosen = new Map<string, string>();

/** The connection is too slow for 720p: the browser's own reading where it
 * has one, else how fast this page's own larger files arrived. */
export function slowConnection(): boolean {
  if (stalled) return true;
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  if (c) {
    return (
      !!c.saveData ||
      (c.effectiveType !== undefined && c.effectiveType !== "4g") ||
      (c.downlink !== undefined && c.downlink < FAST_MBPS)
    );
  }
  const rates = performance
    .getEntriesByType("resource")
    .flatMap((e) => {
      const r = e as PerformanceResourceTiming;
      const ms = r.responseEnd - r.responseStart;
      // Bits per ms is kbit/s.
      return r.encodedBodySize > 50_000 && ms > 10
        ? [(r.encodedBodySize * 8) / ms / 1000]
        : [];
    })
    .sort((a, b) => a - b);
  return rates.length > 0 && rates[rates.length >> 1]! < FAST_MBPS;
}

/** The file a story plays (owner, 2027-01-01): its 480p copy on a slow
 * connection, else the 720p one. */
export function mediaOf(story: Pick<Story, "id" | "media" | "mediaLow">) {
  let media = chosen.get(story.id);
  if (!media) {
    media = story.mediaLow && slowConnection() ? story.mediaLow : story.media;
    chosen.set(story.id, media);
  }
  return media;
}

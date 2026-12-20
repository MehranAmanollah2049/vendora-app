"use client";

import { useEffect } from "react";

import { useAtNow } from "~/hooks/use-now";

const RETRY_MS = 5000;
/** How long an ended deal stays, in seconds: the fresh answer either takes it
 * out or has its next sale (PRD §18.3), and the card doesn't blink. */
const GRACE = 8;

/** `now` in seconds. */
const hasEnded = (endsAt: string | null | undefined, now: number) =>
  Boolean(endsAt) && Date.parse(endsAt!) <= now * 1000;

/** Should its card go, even without a fresh answer? `now` in seconds. */
export const isOver = (endsAt: string | undefined, now: number) =>
  hasEnded(endsAt, now - GRACE);

/** When a deal ends, asks for the data again, so the counts and the next end
 * follow. A cache or a clock that is behind can still answer with it: then
 * again every few seconds. */
export function useLiveDeals(
  nextEndsAt: string | null | undefined,
  refetch: (options: { cancelRefetch: boolean }) => Promise<unknown>,
) {
  const ended = useAtNow((now) => hasEnded(nextEndsAt, now), false);
  useEffect(() => {
    if (!ended) return;
    const ask = () => void refetch({ cancelRefetch: false });
    ask();
    const timer = setInterval(ask, RETRY_MS);
    return () => clearInterval(timer);
  }, [ended, refetch]);
}

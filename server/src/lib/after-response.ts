// Work that runs after the response is sent, without the request waiting for
// it (PRD §9.2). `afterCommit()` hands its side effects here.
//
// On Vercel a function may be frozen once it has answered, so each task is
// also handed to `waitUntil`, which keeps it alive until it settles. Outside
// Vercel `waitUntil` does nothing.
import { waitUntil } from "@vercel/functions";

import { logger } from "./logger.js";

const pending = new Set<Promise<void>>();

/** Starts `task` without waiting for it. A failure is logged, never thrown. */
export function afterResponse(
  label: string,
  task: () => Promise<void>,
  log: Record<string, unknown> = {},
): void {
  const run = Promise.resolve()
    .then(task)
    .catch((err: unknown) => logger.error({ err, ...log }, `${label} failed`))
    .finally(() => pending.delete(run));
  pending.add(run);
  waitUntil(run);
}

/** Waits for every task started so far. Tests call it before reading mail. */
export async function settleAfterResponse(): Promise<void> {
  while (pending.size > 0) await Promise.all(pending);
}

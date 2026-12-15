// Side effects after commit (PRD §9.2): Pusher events, notifications and job
// scheduling must never run for a transaction that rolls back, so a service
// queues them with `afterCommit()` and `inTransaction()` starts them once the
// commit succeeds, through `afterResponse` (logged on failure, `waitUntil` on
// Vercel).
import type { ClientSession } from "mongoose";
import mongoose from "mongoose";

import { afterResponse } from "./after-response.js";

type Effect = { label: string; task: () => Promise<void> };

const queues = new WeakMap<ClientSession, Effect[]>();

/** Runs `fn` in a MongoDB transaction (retried on transient errors), then
 * starts the side effects the successful attempt queued. */
export async function inTransaction<T>(
  fn: (session: ClientSession) => Promise<T>,
): Promise<T> {
  let effects: Effect[] = [];
  const result = await mongoose.connection.transaction(async (session) => {
    // A retried attempt starts over: drop what the failed one queued.
    effects = [];
    queues.set(session, effects);
    return fn(session);
  });
  for (const { label, task } of effects) afterResponse(label, task);
  return result;
}

/** Queues `task` to run once `session`'s transaction commits. */
export function afterCommit(
  session: ClientSession,
  label: string,
  task: () => Promise<void>,
): void {
  const queue = queues.get(session);
  if (!queue)
    throw new Error("afterCommit() needs a session from inTransaction()");
  queue.push({ label, task });
}

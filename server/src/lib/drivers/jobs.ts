// Delayed jobs (PRD §8.2): `JOB_DRIVER=local` runs the handler in-process
// after the delay, so no tunnel is needed locally. QStash joins with the
// auto-process engine, calling the same handlers through signed callbacks.
import { logger } from "../logger.js";

export type JobName =
  "advance" | "expire-order" | "review-summary" | "announce-code";
export type JobHandler = (body: Record<string, unknown>) => Promise<void>;

export type JobDriver = {
  publish(
    name: JobName,
    body: Record<string, unknown>,
    delaySeconds: number,
  ): Promise<void>;
};

const handlers = new Map<JobName, JobHandler>();

/** The simulation module registers each job's handler once at load. */
export function onJob(name: JobName, handler: JobHandler): void {
  handlers.set(name, handler);
}

const localDriver: JobDriver = {
  publish(name, body, delaySeconds) {
    // shortcut: in-process timer, lost on restart; `server.ts` starts the unpaid orders' again and the admin sweep (PRD §8.2) covers the rest, as QStash does in production.
    setTimeout(() => {
      const handler = handlers.get(name);
      if (!handler) return logger.warn({ job: name }, "no job handler");
      handler(body).catch((err: unknown) =>
        logger.error({ err, job: name }, "job failed"),
      );
    }, delaySeconds * 1000).unref();
    return Promise.resolve();
  },
};

export function jobs(): JobDriver {
  return localDriver;
}

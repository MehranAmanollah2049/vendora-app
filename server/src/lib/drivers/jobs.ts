// Delayed jobs (PRD §8.2): `JOB_DRIVER=local` runs the handler in-process
// after the delay, so no tunnel is needed locally; `qstash` publishes a
// message that QStash posts back to `POST /internal/jobs/:name` (signed),
// which runs the same handler.
import { Client, Receiver } from "@upstash/qstash";

import { getEnv, type Env } from "../../config/env.js";
import { logger } from "../logger.js";

export const JOB_NAMES = [
  "advance",
  "expire-order",
  "review-summary",
  "announce-code",
  "expire-story",
  "stories-tick",
  "expire-upload",
] as const;
export type JobName = (typeof JOB_NAMES)[number];

/** Jobs QStash calls by itself on a cron (PRD §8.2), registered by
 * `src/schedule-jobs.ts` on each production deploy. */
export const SCHEDULES: { name: JobName; cron: string }[] = [
  // Story batches and cleanup: `storiesTick`.
  { name: "stories-tick", cron: "0 */12 * * *" },
];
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

/** Runs a job now: the local timer, or QStash's signed call. */
export async function runJob(
  name: JobName,
  body: Record<string, unknown>,
): Promise<void> {
  const handler = handlers.get(name);
  if (!handler) return logger.warn({ job: name }, "no job handler");
  await handler(body);
}

const localDriver: JobDriver = {
  publish(name, body, delaySeconds) {
    // Tests run the advance handler themselves (PRD §8.2): a timer would
    // approve their waiting items in the middle of a test.
    if (name === "advance" && getEnv().NODE_ENV === "test") {
      return Promise.resolve();
    }
    // shortcut: in-process timer, lost on restart; `server.ts` starts the unpaid orders' again and the admin sweep (PRD §8.2) covers the rest, as QStash does in production.
    setTimeout(() => {
      runJob(name, body).catch((err: unknown) =>
        logger.error({ err, job: name }, "job failed"),
      );
    }, delaySeconds * 1000).unref();
    return Promise.resolve();
  },
};

/** Where QStash calls a job back; the signature is checked against it. */
export const jobUrl = (env: Pick<Env, "SERVER_URL">, name: JobName) =>
  `${env.SERVER_URL}/api/v1/internal/jobs/${name}`;

export function createQstashDriver(
  env: Pick<Env, "SERVER_URL" | "QSTASH_URL" | "QSTASH_TOKEN">,
): JobDriver {
  // The env schema requires them with this driver.
  const client = new Client({
    baseUrl: env.QSTASH_URL!,
    token: env.QSTASH_TOKEN!,
  });
  return {
    async publish(name, body, delaySeconds) {
      await client.publishJSON({
        url: jobUrl(env, name),
        body,
        delay: delaySeconds,
      });
    },
  };
}

let driver: JobDriver | undefined;

export function jobs(): JobDriver {
  if (!driver) {
    const env = getEnv();
    driver =
      env.JOB_DRIVER === "qstash" ? createQstashDriver(env) : localDriver;
  }
  return driver;
}

let receiver: Receiver | undefined;

/** Whether QStash signed this call to `name` (PRD §6); never throws. */
export async function verifyJobCall(
  name: JobName,
  signature: string,
  body: string,
): Promise<boolean> {
  const env = getEnv();
  if (env.JOB_DRIVER !== "qstash") return false;
  receiver ??= new Receiver({
    currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY!,
    nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY!,
    devMode: false,
  });
  return receiver
    .verify({ signature, body, url: jobUrl(env, name), clockTolerance: 5 })
    .catch(() => false);
}

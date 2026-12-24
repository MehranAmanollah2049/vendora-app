// Auto-process timers (PRD §4.13): when an item starts waiting, it gets
// `autoAt = now + interval` and an `advance` job for that moment. Services
// call `autoLater()` (or `scheduleAuto()` after their commit); the job's
// handler lives in `autoprocess.service.ts`, which imports the services.
import type { Model, Types } from "mongoose";

import { afterResponse } from "../../lib/after-response.js";
import { jobs } from "../../lib/drivers/jobs.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { logger } from "../../lib/logger.js";
import { Product } from "../catalog/product.model.js";
import { Suggestion } from "../catalog/suggestion.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { Answer } from "../questions/answer.model.js";
import { Question } from "../questions/question.model.js";
import { Request } from "../requests/request.model.js";
import { Review } from "../reviews/review.model.js";
import { readSettings, type Settings } from "../settings/settings.service.js";
import { Withdrawal } from "../wallet/withdrawal.model.js";

export const AUTO_KINDS = [
  "shipment",
  "request",
  "product",
  "suggestion",
  "withdrawal",
  "review",
  "question",
  "answer",
] as const;
export type AutoKind = (typeof AUTO_KINDS)[number];

type Waiting = { status: string; autoAt?: Date };

/** Each kind's collection, read when a job runs (never at load: services
 * and this module import each other's modules). */
export const modelOf = (kind: AutoKind) =>
  ({
    shipment: Shipment,
    request: Request,
    product: Product,
    suggestion: Suggestion,
    withdrawal: Withdrawal,
    review: Review,
    question: Question,
    answer: Answer,
  })[kind] as unknown as Model<Waiting>;

/** The states auto-process moves an item on from. */
export const waitingOf = (kind: AutoKind): string[] =>
  kind === "shipment" ? ["paid", "checking", "sending"] : ["pending"];

/** A row's countdown for the admin queues: only while it waits (a decided
 * item may keep an old `autoAt`, which no job acts on). */
export const waitingAt = (item: { status: string; autoAt?: Date | null }) =>
  item.status === "pending" && item.autoAt ? item.autoAt.toISOString() : null;

/** Admins' pages refetch their queues and nav counts (PRD §4.13). */
export const queueUpdated = (kind: AutoKind) =>
  realtime()
    .publish("private-admins", "queue.updated", { kind })
    .catch((err: unknown) => logger.error({ err }, "queue event failed"));

/** Sets the timer of an item still in `status`, when auto-process is on.
 * A publish that fails leaves it waiting for an admin (PRD §8.2). */
export async function setTimer(
  kind: AutoKind,
  id: Types.ObjectId,
  status: string,
  settings: Settings,
): Promise<void> {
  const { enabled, intervalSec } = settings.autoProcess;
  if (!enabled) return;
  const model = modelOf(kind);
  const autoAt = new Date(Date.now() + intervalSec * 1000);
  const { modifiedCount } = await model.updateOne(
    { _id: id, status },
    { $set: { autoAt } },
    // A timer isn't a change to the item.
    { timestamps: false },
  );
  if (!modifiedCount) return;
  try {
    await jobs().publish(
      "advance",
      { kind, id: id.toHexString(), expectedStatus: status },
      intervalSec,
    );
  } catch (err) {
    logger.warn({ err, kind, id }, "auto-process job not scheduled");
    await model.updateOne(
      { _id: id, autoAt },
      { $unset: { autoAt: 1 } },
      { timestamps: false },
    );
  }
}

/** An item started waiting (or moved on to another waiting state). */
export async function scheduleAuto(
  kind: AutoKind,
  id: Types.ObjectId,
  status = "pending",
): Promise<void> {
  await setTimer(kind, id, status, await readSettings());
  await queueUpdated(kind);
}

/** `scheduleAuto` without waiting for it, for code outside a transaction
 * (inside one, queue it with `afterCommit`). */
export const autoLater = (
  kind: AutoKind,
  id: Types.ObjectId,
  status = "pending",
): void => afterResponse("auto-process", () => scheduleAuto(kind, id, status));

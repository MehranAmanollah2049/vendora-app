// The auto-process engine (PRD §4.13): the `advance` job moves one waiting
// item on through the same function an admin (or, for shipments, the seller)
// uses, with `by: "auto"`. It re-checks everything first, so a job that comes
// late, twice or after an admin acted does nothing.
import { trusted, Types } from "mongoose";
import { z } from "zod";

import { onJob } from "../../lib/drivers/jobs.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { approveProduct } from "../admin/products.service.js";
import { approvePost } from "../admin/moderation.service.js";
import { approveRequest } from "../admin/requests.service.js";
import { approveSuggestion } from "../admin/suggestions.service.js";
import { approveWithdrawal } from "../admin/finance.service.js";
import type { DecidedBy } from "../questions/question-approval.service.js";
import { Shipment } from "../orders/shipment.model.js";
import {
  advanceShipment,
  type NextStatus,
} from "../orders/shipment.service.js";
import {
  readSettings,
  updateSettings,
  type Settings,
  type SettingsPatch,
} from "../settings/settings.service.js";
import { scheduleNextBatch } from "../stories/auto-stories.service.js";
import {
  AUTO_KINDS,
  autoLater,
  modelOf,
  scheduleAuto,
  queueUpdated,
  setTimer,
  waitingOf,
  type AutoKind,
} from "./auto-schedule.js";

/** A job may come a little before its `autoAt` (delays are whole seconds). */
const EARLY_MS = 2_000;
/** The sweep picks up what is this late: its job was lost (PRD §8.2). */
const LOST_MS = 30_000;

const SHIPMENT_NEXT: Record<string, NextStatus> = {
  paid: "checking",
  checking: "sending",
  sending: "delivered",
};

/** Each kind's one step. */
async function step(
  kind: AutoKind,
  id: string,
  status: string,
  by: DecidedBy = "auto",
) {
  switch (kind) {
    case "shipment": {
      const s = await Shipment.findById(id).select("storeId").lean();
      if (!s) return;
      return advanceShipment(s.storeId, id, SHIPMENT_NEXT[status]!, {
        by: "auto",
      });
    }
    case "request":
      return approveRequest(id, by);
    case "product":
      return approveProduct(id);
    case "suggestion":
      return approveSuggestion(id, by);
    case "withdrawal":
      return approveWithdrawal(id, by);
    default:
      return approvePost(kind, id, by);
  }
}

type Approvable = Exclude<AutoKind, "shipment">;

/** An admin's own item needs no approval (owner, 2026-12-26): it goes
 * through at once, decided by them. One that can't yet (a busy store) waits
 * like any other. Call it after the item's transaction. */
export async function approveOwn(
  kind: Approvable,
  id: Types.ObjectId,
  by: Types.ObjectId,
): Promise<"approved" | "pending"> {
  try {
    await step(kind, id.toHexString(), "pending", by);
    await queueUpdated(kind);
    return "approved";
  } catch (error) {
    if (!(error instanceof AppError) || error.status !== 409) throw error;
    await scheduleAuto(kind, id);
    return "pending";
  }
}

/** A new waiting item: an admin's goes through now (`approveOwn`), anyone
 * else's waits for auto-process or an admin. */
export async function startApproval(
  kind: Approvable,
  id: Types.ObjectId,
  user: { _id: Types.ObjectId; role: string },
): Promise<"approved" | "pending"> {
  if (user.role === "admin") return approveOwn(kind, id, user._id);
  autoLater(kind, id);
  return "pending";
}

const advanceBody = z.object({
  kind: z.enum(AUTO_KINDS),
  id: z.string().regex(/^[0-9a-f]{24}$/),
  expectedStatus: z.string().max(20),
});

/** Moves the item on if auto-process is on and it still waits in
 * `expectedStatus` with its timer due; otherwise does nothing. */
export async function advanceItem(
  kind: AutoKind,
  id: string,
  expectedStatus: string,
): Promise<void> {
  if (!waitingOf(kind).includes(expectedStatus)) return;
  const settings = await readSettings();
  if (!settings.autoProcess.enabled) return;
  const _id = new Types.ObjectId(id);
  const due = await modelOf(kind).exists({
    _id,
    status: expectedStatus,
    // An earlier timer of an item set again (switch or interval changed).
    autoAt: trusted({ $lte: new Date(Date.now() + EARLY_MS) }),
  });
  if (!due) return;
  try {
    await step(kind, id, expectedStatus);
  } catch (error) {
    if (!(error instanceof AppError) || error.status !== 409) throw error;
    if (error.code === "STORE_BUSY") {
      // A close-store request waits for the store's shipments (PRD §4.13).
      await setTimer(kind, _id, expectedStatus, settings);
    } else {
      // It can't go through (the person has a store now…): an admin decides.
      logger.info({ kind, id, code: error.code }, "auto-process stopped");
      await modelOf(kind).updateOne(
        { _id },
        { $unset: { autoAt: 1 } },
        { timestamps: false },
      );
    }
  }
  await queueUpdated(kind);
}

onJob("advance", async (body) => {
  const parsed = advanceBody.safeParse(body);
  if (!parsed.success) return logger.warn({ body }, "bad advance job");
  const { kind, id, expectedStatus } = parsed.data;
  await advanceItem(kind, id, expectedStatus);
});

/** The switch or the interval changed (PRD §4.13): off clears every timer
 * (jobs still out then do nothing); on sets every waiting item's timer to
 * now + interval. */
export async function rescheduleAll(settings: Settings): Promise<void> {
  for (const kind of AUTO_KINDS) {
    const model = modelOf(kind);
    if (!settings.autoProcess.enabled) {
      await model.updateMany(
        { autoAt: trusted({ $exists: true }) },
        { $unset: { autoAt: 1 } },
        { timestamps: false },
      );
    } else {
      // shortcut: one job per waiting item, fine for a demo's few dozen; page through them if queues grow.
      const items = await model
        .find({ status: trusted({ $in: waitingOf(kind) }) })
        .select("status")
        .lean();
      await Promise.all(
        items.map((i) => setTimer(kind, i._id, i.status, settings)),
      );
    }
    await queueUpdated(kind);
  }
}

/** The admin dashboard's fallback (PRD §8.2): moves on what is overdue
 * because its job never came (a lost message, a restarted local server). */
export async function sweepOverdue(): Promise<number> {
  if (!(await readSettings()).autoProcess.enabled) return 0;
  const late = new Date(Date.now() - LOST_MS);
  let moved = 0;
  for (const kind of AUTO_KINDS) {
    const items = await modelOf(kind)
      .find({
        status: trusted({ $in: waitingOf(kind) }),
        autoAt: trusted({ $lt: late }),
      })
      .select("status")
      .lean();
    for (const i of items) {
      await advanceItem(kind, i._id.toHexString(), i.status).catch(
        (err: unknown) => logger.error({ err, kind }, "sweep step failed"),
      );
      moved++;
    }
  }
  return moved;
}

/** Admin Settings save (PRD §12.8): turning auto-process on or off, or a new
 * interval, sets every waiting item's timer again. */
export async function saveSettings(patch: SettingsPatch): Promise<Settings> {
  const old = await readSettings();
  const before = old.autoProcess;
  const after = await updateSettings(patch);
  // A new story gap moves the next batch (§4.26).
  if (old.storyEveryHours !== after.storyEveryHours) await scheduleNextBatch();
  if (
    before.enabled !== after.autoProcess.enabled ||
    before.intervalSec !== after.autoProcess.intervalSec
  ) {
    await rescheduleAll(after);
  }
  return after;
}

import mongoose from "mongoose";

import { resetDemoData } from "../../../seed/reset.js";
import { getEnv } from "../../config/env.js";
import { ConflictError } from "../../lib/errors.js";
import { rescheduleAll } from "../autoprocess/autoprocess.service.js";
import { readSettings } from "../settings/settings.service.js";

/** "Reset demo data" (10O, PRD §7.3): the demo seed again, which drops the
 * database, every session with it, so everyone is signed out.
 * shortcut: runs inside the request (seconds locally); a job once the
 * database is big enough to outlast a serverless function. */
export async function resetDemo(): Promise<void> {
  const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = getEnv();
  if (!email || !password) {
    throw new ConflictError(
      "CONFLICT",
      "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD on the server first",
    );
  }
  await resetDemoData({ email, password });
  // The demo's waiting items start their timers (PRD §4.13).
  await rescheduleAll(await readSettings());
  // Stories start as the seed's (owner, 2026-12-30): they are fresh, so the
  // generator carries on from them at its next tick, not on top of them now.
  // `GET /demo`'s time is when the reset ended: a browser that came by while
  // it ran (minutes on Vercel) still forgets what it kept from before.
  await mongoose.connection
    .collection("settings")
    .updateOne({}, { $set: { createdAt: new Date() } });
}

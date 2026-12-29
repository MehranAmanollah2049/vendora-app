import { resetDemoData } from "../../../seed/reset.js";
import { getEnv } from "../../config/env.js";
import { ConflictError } from "../../lib/errors.js";
import { rescheduleAll } from "../autoprocess/autoprocess.service.js";
import { readSettings } from "../settings/settings.service.js";
import { resumeStoryGenerator } from "../stories/auto-stories.service.js";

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
  // A fresh batch of generated stories, and their chain (owner, 2026-12-29).
  await resumeStoryGenerator();
}

import { Router } from "express";

import {
  JOB_NAMES,
  runJob,
  verifyJobCall,
  type JobName,
} from "../../lib/drivers/jobs.js";
import { NotFoundError, UnauthorizedError } from "../../lib/errors.js";
import { ensureDb } from "../../middleware/ensure-db.js";

/** QStash's calls back (PRD §6, §8.2): no cookies, so mounted before the
 * origin check; each handler re-reads what it moves, so a retry is a no-op. */
export const jobRoutes = Router();

jobRoutes.post(
  "/internal/jobs/:name",
  async (req, res, next) => {
    const name = req.params.name as JobName;
    if (!JOB_NAMES.includes(name)) throw new NotFoundError();
    const signed = await verifyJobCall(
      name,
      req.get("Upstash-Signature") ?? "",
      req.rawBody ?? "",
    );
    if (!signed) {
      throw new UnauthorizedError("SIGNATURE_INVALID", "Not signed by QStash");
    }
    await ensureDb(req, res, next);
  },
  async (req, res) => {
    await runJob(
      req.params.name as JobName,
      req.body as Record<string, unknown>,
    );
    res.json({ data: { done: true } });
  },
);

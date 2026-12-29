import type { RequestHandler } from "express";

import { demoResetAt } from "./settings.service.js";

export const demoController: RequestHandler = async (_req, res) => {
  // Read once per visit, and it must show a reset at once.
  res
    .set("Cache-Control", "no-store")
    .json({ data: { resetAt: await demoResetAt() } });
};

import type { RequestHandler } from "express";

import { getHealth } from "./health.service.js";

export const healthController: RequestHandler = async (_req, res) => {
  const health = await getHealth();
  res
    .status(health.db === "up" ? 200 : 503)
    .set("Cache-Control", "no-store")
    .json({ data: health });
};

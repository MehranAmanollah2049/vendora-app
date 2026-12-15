import type { RequestHandler } from "express";

import { connectDb } from "../db/connect.js";

/** Connects on first use: serverless functions have no boot step. The
 * connection is cached, so later requests pay nothing. */
export const ensureDb: RequestHandler = async (_req, _res, next) => {
  await connectDb();
  next();
};

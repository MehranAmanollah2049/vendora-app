import { randomUUID } from "node:crypto";

import type { RequestHandler } from "express";

/**
 * Gives every request an id, returned in `X-Request-Id` and in error bodies.
 * The id is always generated here: a client-sent id is never trusted.
 */
export const requestId: RequestHandler = (req, res, next) => {
  req.id = randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
};

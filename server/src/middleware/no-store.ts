import type { RequestHandler } from "express";

/** Personal answers may never be cached, errors included. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

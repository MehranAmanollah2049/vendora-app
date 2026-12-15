// Route-level rate limits (PRD §6). Rules live next to the routes that use them.
import type { Request, RequestHandler } from "express";

import { consume, type RateLimitRule } from "../lib/rate-limit.js";

/** Counts one hit per request, keyed by IP unless `keyOf` says otherwise.
 * Put it after `validate` when the key comes from the body. */
export function rateLimit(
  rule: RateLimitRule,
  keyOf: (req: Request) => string = (req) => req.ip ?? "",
): RequestHandler {
  return async (req, _res, next) => {
    await consume(rule, keyOf(req));
    next();
  };
}

// The API is reached same-origin through the client's `/api` rewrite, so it
// sends no CORS headers and browsers block cross-origin reads (PRD §1.2, §6).
// This check stops cross-site writes: every state-changing request must come
// from the client's origin (`Origin`, or `Referer` when absent). Machine
// endpoints (webhooks, QStash) mount before it and verify signatures instead.
import type { Request, RequestHandler } from "express";

import { getEnv } from "../config/env.js";
import { CsrfError } from "../lib/errors.js";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isStateChanging(req: Request): boolean {
  return UNSAFE_METHODS.has(req.method);
}

function requestOrigin(req: Request): string | undefined {
  const origin = req.get("origin");
  if (origin) return origin;
  const referer = req.get("referer");
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export const checkOrigin: RequestHandler = (req, _res, next) => {
  if (
    isStateChanging(req) &&
    requestOrigin(req) !== new URL(getEnv().APP_URL).origin
  ) {
    throw new CsrfError();
  }
  next();
};

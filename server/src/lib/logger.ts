import { pino } from "pino";

import { getEnv } from "../config/env.js";

// Never log credentials or tokens (PRD §6).
const REDACT = [
  "req.headers.cookie",
  "req.headers.authorization",
  'req.headers["x-csrf-token"]',
  // Vercel adds its own tokens and signatures to every request.
  'req.headers["x-vercel-oidc-token"]',
  'req.headers["x-vercel-proxy-signature"]',
  'req.headers["x-vercel-is-internal-rewrite-signature"]',
  "req.headers.forwarded",
  'res.headers["set-cookie"]',
  "*.password",
  "*.newPassword",
  "*.currentPassword",
  "*.token",
  "*.refreshToken",
  // Auth bodies identify people: keep emails out of the logs too.
  "*.email",
];

export const logger = pino({
  level: getEnv().LOG_LEVEL,
  redact: { paths: REDACT, censor: "[redacted]" },
});

type LoggedRequest = { url?: string; query?: unknown; params?: unknown };

/**
 * The request as the access log records it (PRD §6). The query string is
 * dropped, both from `url` and as `query`: OAuth callbacks carry codes there,
 * and searches carry text people typed.
 */
export function logSafeRequest<T extends LoggedRequest>(
  req: T,
): Omit<T, "query" | "params"> {
  const { query: _query, params: _params, ...rest } = req;
  return { ...rest, url: rest.url?.split("?")[0] };
}

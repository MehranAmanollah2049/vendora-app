import type { Request, RequestHandler } from "express";

import { afterResponse } from "../../lib/after-response.js";
import { authOf } from "../../middleware/authenticate.js";
import { AuditLog } from "./audit.model.js";

/** Route endings that name the action itself, not a thing. */
const VERBS = new Set([
  "approve",
  "reject",
  "reopen",
  "hide",
  "unhide",
  "show",
  "merge",
  "reorder",
  "bulk",
  "restore",
  "announce",
  "reset",
  "status",
  "cancel",
]);
const METHOD_VERB: Record<string, string> = {
  POST: "create",
  PATCH: "update",
  PUT: "update",
  DELETE: "delete",
};

/** `POST /admin/products/:id/approve` → `products.approve`; `PATCH
 * /admin/users/:id` → `users.update`. */
export function actionOf(method: string, path: string) {
  const raw = path.replace(/^\/admin\//, "").split("/");
  const parts = raw.filter((p) => !p.startsWith(":"));
  const last = raw.at(-1) ?? "";
  const action =
    method === "POST" && VERBS.has(last)
      ? parts.join(".")
      : [...parts, METHOD_VERB[method] ?? method.toLowerCase()].join(".");
  return { action, entity: parts[0] ?? "admin" };
}

const changesOf = (req: Request): Record<string, unknown> => ({
  ...req.params,
  ...(req.body && typeof req.body === "object"
    ? (req.body as Record<string, unknown>)
    : {}),
});

/**
 * Every admin write that succeeds goes to the audit log (PRD §3.23), from
 * one place so no action can forget it. Goes after `requireAdmin`.
 * shortcut: the log keeps what was sent, not the before → after; record
 * old values in the services if the owner wants diffs.
 */
export const audit: RequestHandler = (req, res, next) => {
  if (req.method === "GET" || req.query.dryRun === "1") return next();
  const actorId = authOf(req).user._id;
  res.on("finish", () => {
    const route = req.route as { path: string } | undefined;
    if (res.statusCode >= 400 || !route) return;
    const { action, entity } = actionOf(req.method, route.path);
    const entityId = typeof req.params.id === "string" ? req.params.id : null;
    afterResponse("audit log", async () => {
      await AuditLog.create({
        actorId,
        action,
        entity,
        entityId,
        changes: changesOf(req),
        at: new Date(),
      });
    });
  });
  next();
};

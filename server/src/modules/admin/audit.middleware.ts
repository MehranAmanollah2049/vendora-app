import type { Request, RequestHandler } from "express";

import mongoose, { type Model } from "mongoose";

import { afterResponse } from "../../lib/after-response.js";
import { authOf } from "../../middleware/authenticate.js";
import { Brand } from "../catalog/brand.model.js";
import { Category } from "../catalog/category.model.js";
import { Offer } from "../catalog/offer.model.js";
import { Product } from "../catalog/product.model.js";
import { Suggestion } from "../catalog/suggestion.model.js";
import { DiscountCode } from "../discounts/discount-code.model.js";
import { Banner } from "../home/banner.model.js";
import { Shipment } from "../orders/shipment.model.js";
import { Answer } from "../questions/answer.model.js";
import { Question } from "../questions/question.model.js";
import { Request as SellerRequest } from "../requests/request.model.js";
import { Review } from "../reviews/review.model.js";
import { readSettings } from "../settings/settings.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Withdrawal } from "../wallet/withdrawal.model.js";
import { AuditLog, type AuditChange } from "./audit.model.js";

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
  "run",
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

type Doc = Record<string, unknown>;
type Read = () => Promise<Doc | null>;

const MODELS: Record<string, Model<never>> = {
  users: User as never,
  stores: Store as never,
  products: Product as never,
  suggestions: Suggestion as never,
  requests: SellerRequest as never,
  categories: Category as never,
  brands: Brand as never,
  "discount-codes": DiscountCode as never,
  withdrawals: Withdrawal as never,
  banners: Banner as never,
  reviews: Review as never,
  questions: Question as never,
  answers: Answer as never,
  shipments: Shipment as never,
  offers: Offer as never,
};

/** Reads the record a route changes, by its id (or the one just created);
 * `null` for actions with no single record. */
function readerOf(
  path: string,
  params: Request["params"],
): ((id: string | null) => Read) | null {
  const parts = path.replace(/^\/admin\//, "").split("/");
  if (parts[0] === "settings") return () => () => readSettings();
  if (parts[0] === "vendora" && parts[1] === "store")
    return () => () => Store.findOne({ isPlatform: true }).lean();
  // `/admin/vendora/<thing>/:id`, `/admin/moderation/:type/:id`
  const kind =
    parts[0] === "vendora"
      ? parts[1]
      : parts[0] === "moderation"
        ? String(params.type)
        : parts[0];
  const m = kind ? MODELS[kind] : undefined;
  if (!m) return null;
  return (id) => () =>
    id && mongoose.isValidObjectId(id)
      ? m.findById(id).lean()
      : Promise.resolve(null);
}

/** Never in the log: secrets, and fields that change on their own. */
const SKIP =
  /^(_id|__v|id|createdAt|updatedAt|autoAt|searchText|stats|reviewSummary|history|translations|likes|dislikes|answerCount|lastLoginAt|reserved|saleSold)$|password|hash|token|secret|googleId|telegramId/i;
const L10N_KEYS = new Set(["en", "fa", "ar", "ckb"]);
const isL10n = (v: object) =>
  Object.keys(v).length > 0 && Object.keys(v).every((k) => L10N_KEYS.has(k));
/** A value too big to show (a variant list, a description) keeps only the
 * fact that it changed. */
const MAX_VALUE = 300;

/** `{ autoProcess: { intervalSec: 10 } }` → `{ "autoProcess.intervalSec": 10 }`;
 * localized text stays one value. */
function flatten(doc: Doc, prefix = "", depth = 0, out: Doc = {}): Doc {
  for (const [key, value] of Object.entries(doc)) {
    if (SKIP.test(key)) continue;
    const path = prefix + key;
    if (
      depth < 1 &&
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      !isL10n(value)
    )
      flatten(value as Doc, `${path}.`, depth + 1, out);
    else out[path] = value;
  }
  return out;
}

/** ObjectIds → strings, Dates → ISO strings. */
const plain = (doc: Doc) => JSON.parse(JSON.stringify(doc)) as Doc;
const shown = (v: unknown) =>
  v === undefined || JSON.stringify(v).length > MAX_VALUE ? undefined : v;

/** The fields that differ between two reads of a record, `from` → `to`. */
export function diff(before: Doc, after: Doc): AuditChange[] {
  const a = flatten(plain(before));
  const b = flatten(plain(after));
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((field) => ({ field, from: shown(a[field]), to: shown(b[field]) }));
}

/** What the request sent, for actions with no single record (adjustments,
 * reorders, bulk edits, the demo reset). */
function sentOf(req: Request): AuditChange[] {
  const body = (
    req.body && typeof req.body === "object" ? req.body : {}
  ) as Doc;
  return Object.entries(flatten(plain(body))).map(([field, to]) => ({
    field,
    to: shown(to),
  }));
}

/** The record's name in the log: a title, a name, a code… */
async function labelOf(doc: Doc | null): Promise<unknown> {
  if (!doc) return null;
  for (const key of ["title", "name", "storeName", "code", "number", "email"])
    if (doc[key]) return doc[key];
  if (typeof doc.body === "string") return doc.body.slice(0, 80);
  if (doc.storeId) {
    const store = await Store.findById(doc.storeId).select("name").lean();
    return store?.name ?? null;
  }
  return null;
}

/**
 * Every admin write that succeeds goes to the audit log (PRD §3.23), from
 * one place so no action can forget it. Goes after `requireAdmin`. It reads
 * the changed record before and after the action and keeps the fields that
 * differ, so the log reads "Active → Suspended".
 */
export const audit: RequestHandler = async (req, res, next) => {
  if (req.method === "GET" || req.query.dryRun === "1") return next();
  const actorId = authOf(req).user._id;
  const route = req.route as { path: string } | undefined;
  const id = typeof req.params.id === "string" ? req.params.id : null;
  const reader = route ? readerOf(route.path, req.params) : null;
  const before = reader ? await reader(id)().catch(() => null) : null;
  // A create answers with the new record, so its id is known afterwards.
  let createdId: string | null = null;
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    const data = (body as { data?: { id?: unknown } } | null)?.data;
    if (typeof data?.id === "string") createdId = data.id;
    return json(body);
  };
  res.on("finish", () => {
    if (res.statusCode >= 400 || !route) return;
    const { action, entity } = actionOf(req.method, route.path);
    afterResponse("audit log", async () => {
      const after =
        reader && req.method !== "DELETE"
          ? await reader(id ?? createdId)()
          : null;
      const changes = !reader
        ? sentOf(req)
        : before && after
          ? diff(before, after)
          : before || after
            ? [] // created or deleted: the name says which
            : sentOf(req);
      await AuditLog.create({
        actorId,
        action,
        entity,
        entityId: id ?? createdId,
        target: await labelOf(after ?? before),
        changes,
        at: new Date(),
      });
    });
  });
  next();
};

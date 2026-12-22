// Seller and admin requests, the person's side (PRD §4.23). Admins decide in
// the admin panel (10I), auto-process in 11.
import { Types } from "mongoose";

import { realtime } from "../../lib/drivers/realtime.js";
import {
  AppError,
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
} from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import type { UserFields } from "../users/user.types.js";
import {
  Request,
  type RequestFields,
  type SellerPayload,
} from "./request.model.js";
import type { RequestBody } from "./request.schemas.js";
import type { PublicRequest } from "./request.types.js";

function toPublicRequest(r: RequestFields): PublicRequest {
  return {
    id: r._id.toHexString(),
    type: r.type,
    status: r.status,
    store: r.type === "seller" ? (r.payload as SellerPayload) : null,
    reason: r.reason ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** Every open page of theirs shows the new state (PRD §4.13). */
function announce(r: RequestFields): void {
  realtime()
    .publish(userChannel(r.userId), "request.updated", {
      id: r._id.toHexString(),
      status: r.status,
    })
    .catch((err: unknown) => logger.error({ err }, "request event failed"));
}

/** "Morgan Audio" → "morgan-audio"; a name with no Latin letters → "store". */
export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "store";

/** The name's slug, with `-2`, `-3`… when a store or a waiting request has it. */
export async function uniqueStoreSlug(name: string): Promise<string> {
  const base = slugify(name).slice(0, 50).replace(/-+$/, "");
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken =
      (await Store.exists({ slug })) ||
      (await Request.exists({
        type: "seller",
        status: "pending",
        "payload.storeSlug": slug,
      }));
    if (!taken) return slug;
  }
}

/** The latest of each type; a cancelled one is as if never sent. */
export async function myRequests(
  userId: Types.ObjectId,
): Promise<Record<RequestFields["type"], PublicRequest | null>> {
  const latest = (type: RequestFields["type"]) =>
    Request.findOne({ userId, type }).sort({ createdAt: -1, _id: -1 }).lean();
  const [seller, admin] = await Promise.all([
    latest("seller"),
    latest("admin"),
  ]);
  const shown = (r: RequestFields | null) =>
    r && r.status !== "cancelled" ? toPublicRequest(r) : null;
  return { seller: shown(seller), admin: shown(admin) };
}

export async function sendRequest(
  user: Pick<UserFields, "_id" | "role" | "storeId">,
  body: RequestBody,
): Promise<PublicRequest> {
  if (body.type === "seller" && user.storeId) {
    throw new ConflictError("CONFLICT", "You already have a store");
  }
  if (body.type === "admin" && user.role === "admin") {
    throw new ConflictError("CONFLICT", "You are an admin already");
  }
  const payload =
    body.type === "seller"
      ? {
          ...body.payload,
          storeSlug: await uniqueStoreSlug(body.payload.storeName),
        }
      : {};
  try {
    const request = await Request.create({
      type: body.type,
      userId: user._id,
      payload,
    });
    const saved = request.toObject();
    announce(saved);
    return toPublicRequest(saved);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ConflictError("CONFLICT", "You have a request waiting already");
    }
    throw error;
  }
}

/** Only while it waits. */
export async function cancelRequest(
  userId: Types.ObjectId,
  id: string,
): Promise<PublicRequest> {
  const _id = new Types.ObjectId(id);
  const request = await Request.findOneAndUpdate(
    { _id, userId, status: "pending" },
    { $set: { status: "cancelled" }, $unset: { autoAt: 1 } },
    { returnDocument: "after" },
  ).lean();
  if (!request) {
    if (!(await Request.exists({ _id, userId }))) throw new NotFoundError();
    throw new AppError(409, "INVALID_TRANSITION", "It is not waiting");
  }
  announce(request);
  return toPublicRequest(request);
}

// Requests (PRD §4.23, §12.8): people who want to sell, help run Vendora or
// close their store. An admin approves or rejects with a reason; auto-process
// calls the same functions (11A, 11C).
import { trusted, type ClientSession, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import {
  ConflictError,
  isDuplicateKeyError,
  NotFoundError,
} from "../../lib/errors.js";
import { scheduleAuto, waitingAt } from "../autoprocess/auto-schedule.js";
import { notify } from "../notifications/notification.service.js";
import {
  Request,
  REQUEST_TYPES,
  type RequestFields,
  type SellerPayload,
} from "../requests/request.model.js";
import { announce } from "../requests/request.service.js";
import { closeStore, openShipments } from "../stores/close-store.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type { AdminRequest, RequestType } from "./admin.types.js";

export const ADMIN_REQUESTS_PER_PAGE = 20;

/** One type: the waiting ones oldest first, or the decided newest first.
 * `counts`: what waits, per type. */
export async function listAdminRequests(
  type: RequestType,
  status: "pending" | "decided",
  page: number,
): Promise<{
  data: AdminRequest[];
  total: number;
  counts: Record<RequestType, number>;
}> {
  const filter =
    status === "pending"
      ? { type, status: "pending" as const }
      : { type, status: trusted({ $in: ["approved", "rejected"] as const }) };
  const sort = status === "pending" ? 1 : -1;
  const [rows, total, counts] = await Promise.all([
    Request.find(filter)
      .sort(
        status === "pending"
          ? { createdAt: sort, _id: sort }
          : { decidedAt: sort, _id: sort },
      )
      .skip((page - 1) * ADMIN_REQUESTS_PER_PAGE)
      .limit(ADMIN_REQUESTS_PER_PAGE)
      .lean(),
    Request.countDocuments(filter),
    Promise.all(
      REQUEST_TYPES.map((t) =>
        Request.countDocuments({ type: t, status: "pending" }),
      ),
    ),
  ]);
  const people = await User.find({
    _id: trusted({
      $in: rows.flatMap((r) => [
        r.userId,
        ...(r.decidedBy && r.decidedBy !== "auto" ? [r.decidedBy] : []),
      ]),
    }),
  })
    .select("name email avatarUrl storeId")
    .lean();
  const personOf = new Map(people.map((u) => [String(u._id), u]));
  // A close-store request names the store its person has now.
  const closing = rows.filter((r) => r.type === "close_store");
  const stores = await Store.find({
    _id: trusted({
      $in: closing.flatMap(
        (r) => personOf.get(String(r.userId))?.storeId ?? [],
      ),
    }),
  })
    .select("name slug logo")
    .lean();
  const busy = await Promise.all(stores.map((s) => openShipments(s._id)));

  const data = rows.map((r): AdminRequest => {
    const person = personOf.get(String(r.userId));
    const i = stores.findIndex((s) => s._id.equals(person?.storeId ?? null));
    const store = r.type === "close_store" ? stores[i] : undefined;
    return {
      id: r._id.toHexString(),
      type: r.type,
      status: r.status,
      user: {
        id: r.userId.toHexString(),
        name: person?.name ?? "",
        email: person?.email ?? "",
        avatarUrl: person?.avatarUrl ?? null,
      },
      store: r.type === "seller" ? (r.payload as SellerPayload) : null,
      closing: store
        ? {
            name: store.name,
            slug: store.slug,
            logo: store.logo ?? null,
            openShipments: busy[i]!,
          }
        : r.type === "close_store"
          ? {
              // Gone once approved: the name it was closed under.
              name: (r.payload as { storeName?: string }).storeName ?? "",
              slug: null,
              logo: null,
              openShipments: 0,
            }
          : null,
      reason: r.status === "rejected" ? (r.reason ?? null) : null,
      decided:
        r.status !== "pending" && r.decidedAt
          ? {
              by:
                r.decidedBy === "auto"
                  ? null
                  : (personOf.get(String(r.decidedBy))?.name ?? null),
              at: r.decidedAt.toISOString(),
            }
          : null,
      createdAt: r.createdAt.toISOString(),
      autoAt: waitingAt(r),
    };
  });
  return {
    data,
    total,
    counts: Object.fromEntries(
      REQUEST_TYPES.map((t, i) => [t, counts[i]!]),
    ) as Record<RequestType, number>,
  };
}

const refuse = () =>
  new ConflictError("INVALID_TRANSITION", "This request changed meanwhile");

async function requestOf(id: string) {
  const r = await Request.findById(id).lean();
  if (!r) throw new NotFoundError("Request not found");
  return r;
}

/** Their page shows the decision live, and they hear it. */
function tellPerson(
  session: ClientSession,
  r: RequestFields,
  status: "approved" | "rejected" | "pending",
  reason?: string,
) {
  afterCommit(session, "request decided", async () => {
    announce({ ...r, status });
    if (status === "pending") return;
    const link = "/account/partner";
    await notify(
      r.userId,
      status === "approved"
        ? {
            category: "requests",
            type: "request.approved",
            params: { kind: r.type },
            link,
          }
        : {
            category: "requests",
            type: "request.rejected",
            params: { kind: r.type, reason: reason ?? "" },
            link,
          },
    );
  });
}

/** Moves it from `pending`, or answers `409` when it isn't waiting. */
async function decide(
  session: ClientSession,
  r: RequestFields,
  $set: Partial<RequestFields>,
) {
  const { modifiedCount } = await Request.updateOne(
    { _id: r._id, status: "pending" },
    { $set: { ...$set, decidedAt: new Date() }, $unset: { autoAt: 1 } },
    { session },
  );
  if (!modifiedCount) throw refuse();
}

/**
 * Approves a request: a seller's opens its store (`active`, the owner's
 * `storeId` set), an admin's makes the person an admin, a close-store one
 * deletes the store (`closeStore`, `409 STORE_BUSY` while it has shipments
 * to finish). The person is told either way.
 */
export async function approveRequest(
  id: string,
  by: Types.ObjectId | "auto",
): Promise<void> {
  const r = await requestOf(id);
  if (r.status !== "pending") throw refuse();
  await inTransaction(async (session) => {
    await decide(session, r, { status: "approved", decidedBy: by });
    const user = await User.findById(r.userId)
      .select("role storeId")
      .session(session)
      .lean();
    if (!user) throw new NotFoundError("User not found");
    if (r.type === "admin") {
      await User.updateOne(
        { _id: r.userId },
        { $set: { role: "admin" } },
        { session },
      );
    } else if (r.type === "seller") {
      if (user.storeId) {
        throw new ConflictError("CONFLICT", "They have a store already");
      }
      const p = r.payload as SellerPayload;
      try {
        const [store] = await Store.create(
          [
            {
              name: p.storeName,
              slug: p.storeSlug,
              ownerId: r.userId,
              description: { en: p.description },
              businessType: p.businessType,
              contact: p.contact,
              address: p.address,
            },
          ],
          { session },
        );
        await User.updateOne(
          { _id: r.userId },
          { $set: { storeId: store!._id } },
          { session },
        );
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new ConflictError(
            "CONFLICT",
            "Another store has this name or link now",
          );
        }
        throw error;
      }
    } else {
      if (!user.storeId) throw new ConflictError("CONFLICT", "No store");
      const store = await Store.findById(user.storeId)
        .select("name")
        .session(session)
        .lean();
      await Request.updateOne(
        { _id: r._id },
        { $set: { payload: { storeName: store?.name ?? "" } } },
        { session },
      );
      await closeStore(user.storeId, session);
    }
    tellPerson(session, r, "approved");
  });
}

/** Rejects it with the reason they read on Become a partner. */
export async function rejectRequest(
  id: string,
  reason: string,
  by: Types.ObjectId | "auto",
): Promise<void> {
  const r = await requestOf(id);
  await inTransaction(async (session) => {
    await decide(session, r, { status: "rejected", reason, decidedBy: by });
    tellPerson(session, r, "rejected", reason);
  });
}

/**
 * Undo of a rejection: it waits again. An approval has no Undo (it opened a
 * store, made an admin or deleted a store), so the client confirms first.
 * shortcut: the person's rejection notification stays, as for products.
 */
export async function reopenRequest(id: string): Promise<void> {
  const r = await requestOf(id);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Request.updateOne(
      { _id: r._id, status: "rejected" },
      {
        $set: { status: "pending" },
        $unset: { reason: 1, decidedBy: 1, decidedAt: 1 },
      },
      { session },
    ).catch((error: unknown) => {
      // They sent a new one meanwhile.
      if (isDuplicateKeyError(error)) throw refuse();
      throw error;
    });
    if (!modifiedCount) throw refuse();
    tellPerson(session, r, "pending");
  });
  await scheduleAuto("request", r._id);
}

// Users (10J, PRD §2.1, §12.8): everyone with an account, and the two
// things an admin changes on one: the admin role and whether they can sign in.
import { trusted, type ClientSession, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { Session } from "../auth/session.model.js";
import { notify } from "../notifications/notification.service.js";
import { Order } from "../orders/order.model.js";
import { userChannel } from "../realtime/realtime.service.js";
import { Store } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import type { UserFields } from "../users/user.types.js";
import { Account } from "../wallet/account.model.js";
import { walletOf } from "../wallet/ledger.service.js";
import type { AdminUsersQuery, UserPatch } from "./admin.schemas.js";
import type { AdminUser, AdminUserRow } from "./admin.types.js";

export const ADMIN_USERS_PER_PAGE = 20;
const escape = (q: string) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Orders they paid for, refunded ones too. */
const PAID = ["paid", "completed", "cancelled"];

const ROLE_FILTER = {
  user: { role: "user", storeId: null },
  seller: { role: "user", storeId: trusted({ $ne: null }) },
  admin: { role: "admin" },
} as const;

/** The pill: an admin with a store is still shown as an admin. */
const roleOf = (u: UserFields): AdminUserRow["role"] =>
  u.role === "admin" ? "admin" : u.storeId ? "seller" : "user";

async function toRows(
  users: UserFields[],
  me: Types.ObjectId,
): Promise<AdminUserRow[]> {
  const ids = users.map((u) => u._id);
  const [orders, accounts, stores] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; n: number }>([
      {
        $match: {
          userId: trusted({ $in: ids }),
          status: trusted({ $in: PAID }),
        },
      },
      { $group: { _id: "$userId", n: { $sum: 1 } } },
    ]),
    Account.find({ owner: trusted({ $in: ids.map(walletOf) }) })
      .select("owner available")
      .lean(),
    Store.find({ _id: trusted({ $in: users.flatMap((u) => u.storeId ?? []) }) })
      .select("name")
      .lean(),
  ]);
  return users.map((u) => {
    const store = u.storeId && stores.find((s) => s._id.equals(u.storeId));
    return {
      id: u._id.toHexString(),
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl ?? null,
      role: roleOf(u),
      status: u.status,
      store: store ? { id: store._id.toHexString(), name: store.name } : null,
      orders: orders.find((o) => o._id.equals(u._id))?.n ?? 0,
      wallet: accounts.find((a) => a.owner === walletOf(u._id))?.available ?? 0,
      createdAt: u.createdAt.toISOString(),
      me: u._id.equals(me),
    };
  });
}

/** One page of users, newest first. */
export async function listAdminUsers(
  { q, role, status, page }: AdminUsersQuery,
  me: Types.ObjectId,
) {
  const re = q && new RegExp(escape(q), "i");
  const filter = {
    ...(re && { $or: [{ name: re }, { email: re }] }),
    ...(role && ROLE_FILTER[role]),
    ...(status && { status }),
  };
  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * ADMIN_USERS_PER_PAGE)
      .limit(ADMIN_USERS_PER_PAGE)
      .lean(),
    User.countDocuments(filter),
  ]);
  return { data: await toRows(users, me), total };
}

/** One user with their store; their orders come from `/admin/orders`. */
export async function getAdminUser(
  id: string,
  me: Types.ObjectId,
): Promise<AdminUser> {
  const user = await User.findById(id).lean();
  if (!user) throw new NotFoundError("User not found");
  const [[row], store] = await Promise.all([
    toRows([user], me),
    user.storeId
      ? Store.findById(user.storeId)
          .select("name slug logo address.city stats.salesCount status")
          .lean()
      : null,
  ]);
  return {
    ...row!,
    store: store && {
      id: store._id.toHexString(),
      name: store.name,
      slug: store.slug,
      logo: store.logo ?? null,
      city: store.address.city,
      salesCount: store.stats.salesCount,
      status: store.status,
    },
  };
}

/**
 * Fails the transaction when no active admin remains. It writes to every
 * remaining active admin, so two admins demoting each other at once
 * conflict and MongoDB retries the loser, which then sees the truth (as
 * inventory-app).
 */
async function assertAdminRemains(session: ClientSession) {
  const { modifiedCount } = await User.updateMany(
    { role: "admin", status: "active" },
    { $set: { updatedAt: new Date() } },
    { session, timestamps: false },
  );
  if (modifiedCount === 0) {
    throw new ConflictError(
      "LAST_ADMIN",
      "This is the last active admin. Make someone else an admin first",
    );
  }
}

/**
 * Makes them an admin or takes it back, or lets them sign in or not (PRD
 * §2.1). Never your own account, never the last active admin. A role change
 * tells them (`security`) and refreshes their open pages (`me.updated`);
 * deactivating ends every session at once.
 */
export async function updateAdminUser(
  id: string,
  patch: UserPatch,
  me: Types.ObjectId,
): Promise<void> {
  if (me.equals(id)) {
    throw new ConflictError(
      "OWN_ACCOUNT",
      "You can't change your own role or access",
    );
  }
  await inTransaction(async (session) => {
    const user = await User.findById(id).session(session).lean();
    if (!user) throw new NotFoundError("User not found");
    const role = patch.role ?? user.role;
    const status = patch.status ?? user.status;
    if (role === user.role && status === user.status) return;
    await User.updateOne(
      { _id: user._id },
      { $set: { role, status } },
      { session },
    );
    const wasAdmin = user.role === "admin" && user.status === "active";
    if (wasAdmin && !(role === "admin" && status === "active")) {
      await assertAdminRemains(session);
    }
    if (status === "deactivated" && user.status === "active") {
      await Session.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: "deactivated" } },
        { session },
      );
    }
    afterCommit(session, "user changed", async () => {
      await realtime().publish(userChannel(user._id), "me.updated", {});
      if (role !== user.role) {
        await notify(user._id, {
          category: "security",
          type: "role.changed",
          params: { role },
          link: role === "admin" ? "/admin" : "/account",
        });
      }
    });
  });
}

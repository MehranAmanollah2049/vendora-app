// Stores (10K, PRD §2.3, §12.8): every store, and suspend / activate. A
// suspended store's live offers move to `suspended`, which every storefront
// query already leaves out (they read `active` only), and come back on
// activation; the seller's own pauses stay as they were.
import { trusted, type Types } from "mongoose";

import { afterCommit, inTransaction } from "../../lib/after-commit.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { Offer } from "../catalog/offer.model.js";
import { recordPrices } from "../catalog/price-history.service.js";
import { refreshOfferStats } from "../catalog/product-stats.service.js";
import { notify } from "../notifications/notification.service.js";
import { storeChannel } from "../realtime/realtime.service.js";
import { Store, type StoreFields } from "../stores/store.model.js";
import { User } from "../users/user.model.js";
import { Account } from "../wallet/account.model.js";
import type { AdminStoresQuery, StorePatch } from "./admin.schemas.js";
import type { AdminStore, AdminStoreRow, StoreCounts } from "./admin.types.js";

export const ADMIN_STORES_PER_PAGE = 20;

const accountOf = (id: Types.ObjectId) => `store:${id.toHexString()}` as const;

async function toRows(stores: StoreFields[]): Promise<AdminStoreRow[]> {
  const [owners, accounts] = await Promise.all([
    User.find({ _id: trusted({ $in: stores.flatMap((s) => s.ownerId ?? []) }) })
      .select("name avatarUrl")
      .lean(),
    Account.find({
      owner: trusted({ $in: stores.map((s) => accountOf(s._id)) }),
    })
      .select("owner available pending")
      .lean(),
  ]);
  return stores.map((s) => {
    const owner = s.ownerId && owners.find((u) => u._id.equals(s.ownerId));
    const account = accounts.find((a) => a.owner === accountOf(s._id));
    return {
      id: s._id.toHexString(),
      name: s.name,
      slug: s.slug,
      logo: s.logo ?? null,
      isPlatform: s.isPlatform,
      status: s.status,
      reason: s.suspendedReason ?? null,
      owner: owner
        ? {
            id: owner._id.toHexString(),
            name: owner.name,
            avatarUrl: owner.avatarUrl ?? null,
          }
        : null,
      city: s.address.city,
      rating: s.rating,
      salesCount: s.stats.salesCount,
      // Vendora's sales go to the platform account (Finance shows it).
      balance: s.isPlatform
        ? null
        : {
            available: account?.available ?? 0,
            pending: account?.pending ?? 0,
          },
      createdAt: s.createdAt.toISOString(),
    };
  });
}

/** One page of stores, Vendora first, then the newest. */
export async function listAdminStores({ status, page }: AdminStoresQuery) {
  const filter = status ? { status } : {};
  const [stores, total, byStatus] = await Promise.all([
    Store.find(filter)
      .sort({ isPlatform: -1, createdAt: -1, _id: -1 })
      .skip((page - 1) * ADMIN_STORES_PER_PAGE)
      .limit(ADMIN_STORES_PER_PAGE)
      .lean(),
    Store.countDocuments(filter),
    Store.aggregate<{ _id: StoreFields["status"]; n: number }>([
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
  ]);
  const n = (s: StoreFields["status"]) =>
    byStatus.find((x) => x._id === s)?.n ?? 0;
  const counts: StoreCounts = {
    all: n("active") + n("suspended"),
    active: n("active"),
    suspended: n("suspended"),
  };
  return { data: await toRows(stores), total, counts };
}

/** One store, with its contact and how many offers it has live. */
export async function getAdminStore(id: string): Promise<AdminStore> {
  const store = await Store.findById(id).lean();
  if (!store) throw new NotFoundError("Store not found");
  const [[row], offers] = await Promise.all([
    toRows([store]),
    Offer.countDocuments({
      storeId: store._id,
      status: trusted({ $in: ["active", "suspended"] }),
    }),
  ]);
  return {
    ...row!,
    contact: store.contact,
    productCount: store.stats.productCount,
    offerCount: offers,
  };
}

/**
 * Suspends a store (its offers leave the storefront, its panel only reads)
 * or makes it active again. Vendora can't be suspended. Setting the status
 * it has already changes nothing.
 */
export async function setStoreStatus(
  id: string,
  { status, reason }: StorePatch,
): Promise<void> {
  const store = await Store.findById(id)
    .select("isPlatform status ownerId")
    .lean();
  if (!store) throw new NotFoundError("Store not found");
  if (store.isPlatform) {
    throw new ConflictError("CONFLICT", "Vendora can't be suspended");
  }
  if (store.status === status) return;
  const [from, to] =
    status === "suspended"
      ? (["active", "suspended"] as const)
      : (["suspended", "active"] as const);
  await inTransaction(async (session) => {
    const { modifiedCount } = await Store.updateOne(
      { _id: store._id, status: store.status },
      status === "suspended"
        ? { $set: { status, suspendedReason: reason } }
        : { $set: { status }, $unset: { suspendedReason: 1 } },
      { session },
    );
    if (!modifiedCount) {
      throw new ConflictError("CONFLICT", "The store changed meanwhile");
    }
    const products: Types.ObjectId[] = await Offer.distinct("productId", {
      storeId: store._id,
      status: from,
    }).session(session);
    await Offer.updateMany(
      { storeId: store._id, status: from },
      { $set: { status: to } },
      { session },
    );
    for (const productId of products) {
      await refreshOfferStats(productId, session);
    }
    afterCommit(session, "store status", async () => {
      await realtime().publish(storeChannel(store._id), "store.updated", {});
      if (store.ownerId) {
        await notify(
          store.ownerId,
          status === "suspended"
            ? {
                category: "seller",
                type: "store.suspended",
                params: { reason: reason ?? "" },
                link: "/seller",
              }
            : {
                category: "seller",
                type: "store.activated",
                params: {},
                link: "/seller",
              },
        );
      }
      for (const productId of products) await recordPrices(productId);
    });
  });
}

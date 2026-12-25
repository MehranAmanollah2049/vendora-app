import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import { insertDemoData } from "../../seed/demo.js";
import type {
  AdminStore,
  AdminStoreRow,
} from "../../src/modules/admin/admin.types.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { createUser, signIn, type Jar } from "../helpers/auth.js";
import { add, app, buyer, data, send, vendora } from "../helpers/checkout.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();
let admin: Jar;

// A seller store with a product no other store sells.
const only = data.offers.find(
  (o) =>
    o.status === "active" &&
    o.stock > 5 &&
    !o.storeId.equals(vendora._id) &&
    data.offers.every(
      (x) =>
        !x.productId.equals(o.productId) ||
        x.storeId.equals(o.storeId) ||
        x.status !== "active",
    ),
)!;
const store = data.stores.find((s) => s._id.equals(only.storeId))!;
const id = store._id.toHexString();

beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
});

const errorCode = (res: { body: unknown }) =>
  (res.body as { error: { code: string } }).error.code;
const total = async () =>
  (
    (await send(admin, "get", "/products", {}).expect(200)).body as {
      meta: { total: number };
    }
  ).meta.total;
const suspend = (reason = "Fake reviews on several products.") =>
  send(admin, "patch", `/admin/stores/${id}`, { status: "suspended", reason });

describe("admin stores", () => {
  it("is for admins only", async () => {
    const someone = await buyer();
    await send(someone.jar, "get", "/admin/stores", {}).expect(403);
  });

  it("lists Vendora first, with counts, owners and balances", async () => {
    const res = await send(admin, "get", "/admin/stores", {}).expect(200);
    const body = res.body as {
      data: AdminStoreRow[];
      meta: { counts: Record<string, number> };
    };
    expect(body.data[0]).toMatchObject({ isPlatform: true, balance: null });
    expect(typeof body.data[1]?.balance?.available).toBe("number");
    expect(typeof body.data[1]?.balance?.pending).toBe("number");
    expect(body.meta.counts).toEqual({
      all: data.stores.length,
      active: data.stores.length,
      suspended: 0,
    });
    const one = await send(admin, "get", `/admin/stores/${id}`, {}).expect(200);
    const detail = (one.body as { data: AdminStore }).data;
    expect(detail).toMatchObject({
      id,
      name: store.name,
      contact: store.contact,
    });
    expect(typeof detail.offerCount).toBe("number");
  });

  it("suspending hides its offers from the storefront until it is active", async () => {
    const paused = data.offers.find(
      (o) => o.storeId.equals(store._id) && !o._id.equals(only._id),
    );
    if (paused) {
      await Offer.updateOne({ _id: paused._id }, { status: "paused" });
    }
    const before = await total();
    await suspend().expect(204);
    await settleAfterResponse();
    const told = () =>
      Notification.find({ userId: store.ownerId }).sort({ _id: 1 }).lean();
    expect((await told()).at(-1)).toMatchObject({
      type: "store.suspended",
      params: { reason: "Fake reviews on several products." },
    });
    expect(await total()).toBeLessThan(before);
    expect((await Offer.findById(only._id).lean())?.status).toBe("suspended");
    const me = await buyer();
    await send(me.jar, "post", "/cart/items", {
      offerId: only._id.toHexString(),
      qty: 1,
    }).expect((res) => expect(res.status).not.toBe(200));

    const suspended = await send(
      admin,
      "get",
      "/admin/stores?status=suspended",
      {},
    );
    expect((suspended.body as { data: AdminStoreRow[] }).data).toEqual([
      expect.objectContaining({
        id,
        status: "suspended",
        reason: "Fake reviews on several products.",
      }),
    ]);

    await send(admin, "patch", `/admin/stores/${id}`, {
      status: "active",
    }).expect(204);
    await settleAfterResponse();
    expect((await told()).at(-1)).toMatchObject({ type: "store.activated" });
    expect(await total()).toBe(before);
    expect((await Offer.findById(only._id).lean())?.status).toBe("active");
    if (paused) {
      expect((await Offer.findById(paused._id).lean())?.status).toBe("paused");
    }
    expect((await Store.findById(id).lean())?.suspendedReason).toBeUndefined();
    await add(me.jar, only);
  });

  it("leaves the owner's panel read-only", async () => {
    const owner = await createUser({ email: "owner@example.com" });
    await User.updateOne({ _id: owner._id }, { storeId: store._id });
    const jar = await signIn(app, "owner@example.com");
    await suspend().expect(204);
    await send(jar, "get", "/seller/offers", {}).expect(200);
    const res = await send(jar, "post", "/seller/discount-codes", {
      code: "NOPE-1",
      type: "percent",
      value: 10,
      startsAt: new Date().toISOString(),
    }).expect(403);
    expect(errorCode(res)).toBe("STORE_SUSPENDED");
  });

  it("needs a reason, and never suspends Vendora", async () => {
    await suspend("").expect(422);
    await send(admin, "patch", `/admin/stores/${id}`, {
      status: "suspended",
    }).expect(422);
    await send(admin, "patch", `/admin/stores/${vendora._id.toHexString()}`, {
      status: "suspended",
      reason: "Testing",
    }).expect(409);
  });
});

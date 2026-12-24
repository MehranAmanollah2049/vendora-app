import type { Types } from "mongoose";
import mongoose, { trusted } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type { AdminRequest } from "../../src/modules/admin/admin.types.js";
import { Offer } from "../../src/modules/catalog/offer.model.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
import { Order } from "../../src/modules/orders/order.model.js";
import { Shipment } from "../../src/modules/orders/shipment.model.js";
import { Request } from "../../src/modules/requests/request.model.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const data = buildDemoData({
  now: new Date(),
  adminEmail: "admin@admin.com",
  adminPasswordHash: "unused",
  demoPasswordHash: "unused",
});
const store = data.stores.find((s) => !s.isPlatform)!;

const get = (jar: Partial<Jar>, path: string) =>
  request(app)
    .get(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
const post = (jar: Partial<Jar>, path: string, body?: object) =>
  request(app)
    .post(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);
type Body = { data: AdminRequest[]; meta: { counts: Record<string, number> } };
const list = async (query: string) =>
  ((await get(admin, `/admin/requests?${query}`).expect(200)).body as Body)
    .data;

const payload = {
  storeName: "Hana Home",
  storeSlug: "hana-home",
  description: "Handmade cushions and throws.",
  businessType: "individual",
  contact: { email: "hana@example.com", phone: "+14155550142" },
  address: { country: "US", city: "Austin", line1: "1 Main St" },
} as const;

let admin: Jar;
let person: Types.ObjectId;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  person = (await createUser({ email: "hana@example.com" }))._id;
});

describe("admin requests", () => {
  it("is for admins only", async () => {
    await get({}, "/admin/requests").expect(401);
    const jar = await signIn(app, "hana@example.com");
    await get(jar, "/admin/requests").expect(403);
  });

  it("approves a seller request: the store opens and the person is told", async () => {
    const r = await Request.create({ type: "seller", userId: person, payload });
    const [row] = await list("type=seller");
    expect(row).toMatchObject({
      id: r.id,
      user: { name: "Test Person", email: "hana@example.com" },
      store: { storeName: "Hana Home" },
    });

    await post(admin, `/admin/requests/${r.id}/approve`).expect(204);
    await settleAfterResponse();
    const opened = await Store.findOne({ slug: "hana-home" }).lean();
    expect(opened).toMatchObject({ status: "active", ownerId: person });
    expect((await User.findById(person).lean())!.storeId).toEqual(opened!._id);
    expect(
      await Notification.exists({ userId: person, type: "request.approved" }),
    ).toBeTruthy();
    const [done] = await list("type=seller&status=decided");
    expect(done).toMatchObject({
      status: "approved",
      decided: { by: "Test Person" },
    });
    // Not twice.
    await post(admin, `/admin/requests/${r.id}/approve`).expect(409);
  });

  it("approves an admin request", async () => {
    const r = await Request.create({ type: "admin", userId: person });
    await post(admin, `/admin/requests/${r.id}/approve`).expect(204);
    expect((await User.findById(person).lean())!.role).toBe("admin");
  });

  it("rejects with a reason, and Undo puts it back in the queue", async () => {
    const r = await Request.create({ type: "admin", userId: person });
    await post(admin, `/admin/requests/${r.id}/reject`, {
      reason: "short",
    }).expect(422);
    await post(admin, `/admin/requests/${r.id}/reject`, {
      reason: "We have enough admins for now.",
    }).expect(204);
    await settleAfterResponse();
    expect(await Request.findById(r.id).lean()).toMatchObject({
      status: "rejected",
      reason: "We have enough admins for now.",
    });
    expect(
      await Notification.exists({ userId: person, type: "request.rejected" }),
    ).toBeTruthy();
    await post(admin, `/admin/requests/${r.id}/reopen`).expect(204);
    expect((await list("type=admin"))[0]).toMatchObject({
      id: r.id,
      status: "pending",
      reason: null,
    });
  });

  it("closes a store once its shipments are done, keeping its orders", async () => {
    const owner = store.ownerId!;
    const r = await Request.create({ type: "close_store", userId: owner });
    const open = await Shipment.countDocuments({
      storeId: store._id,
      status: trusted({ $nin: ["delivered", "cancelled"] }),
    });
    const [row] = await list("type=close_store");
    expect(row!.closing).toMatchObject({
      name: store.name,
      openShipments: open,
    });
    if (open) {
      const res = await post(admin, `/admin/requests/${r.id}/approve`);
      expect(res.status).toBe(409);
      expect((res.body as { error: { code: string } }).error.code).toBe(
        "STORE_BUSY",
      );
      await Shipment.updateMany(
        { storeId: store._id },
        { $set: { status: "delivered" } },
      );
    }
    // A product only this store sells, as if it sent it.
    const sellers = await Offer.aggregate<{ _id: Types.ObjectId }>([
      { $group: { _id: "$productId", stores: { $addToSet: "$storeId" } } },
      { $match: { stores: [store._id] } },
    ]);
    expect(sellers.length).toBeGreaterThan(0);
    await Product.updateOne(
      { _id: sellers[0]!._id },
      { $set: { "createdBy.storeId": store._id } },
    );
    const orders = await Order.countDocuments();
    const own = await Product.distinct("_id", {
      "createdBy.storeId": store._id,
    });
    const shared = await Offer.distinct("productId", {
      productId: trusted({ $in: own }),
      storeId: trusted({ $ne: store._id }),
    });

    await post(admin, `/admin/requests/${r.id}/approve`).expect(204);
    expect(await Store.exists({ _id: store._id })).toBeNull();
    expect(await Offer.exists({ storeId: store._id })).toBeNull();
    expect((await User.findById(owner).lean())!.storeId).toBeNull();
    expect(await Product.countDocuments({ _id: trusted({ $in: own }) })).toBe(
      shared.length,
    );
    expect(await Order.countDocuments()).toBe(orders);
    const [done] = await list("type=close_store&status=decided");
    expect(done!.closing).toMatchObject({ name: store.name, slug: null });
  });
});

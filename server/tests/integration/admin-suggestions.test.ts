import mongoose, { Types } from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { settleAfterResponse } from "../../src/lib/after-response.js";
import type { AdminSuggestion } from "../../src/modules/admin/admin.types.js";
import { Product } from "../../src/modules/catalog/product.model.js";
import { Suggestion } from "../../src/modules/catalog/suggestion.model.js";
import { Notification } from "../../src/modules/notifications/notification.model.js";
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
const product = data.products.find((p) => p.status === "approved")!;
const store = data.stores.find((s) => !s.isPlatform)!;

const send = (jar: Partial<Jar>, path: string) =>
  request(app)
    .get(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar));
type Body = {
  data: AdminSuggestion[];
  meta: { counts: Record<string, number> };
};
const bodyOf = (res: { body: unknown }) => res.body as Body;
const post = (jar: Partial<Jar>, path: string, body?: object) =>
  request(app)
    .post(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token ?? "")
    .send(body);

let admin: Jar;
let user: Jar;
let titleId: string;
let noteId: string;
const sellerId = store.ownerId!;
beforeEach(async () => {
  await insertDemoData(mongoose.connection.db!, data, { priceHistory: false });
  await Suggestion.deleteMany({});
  titleId = new Types.ObjectId().toHexString();
  noteId = new Types.ObjectId().toHexString();
  await Suggestion.collection.insertMany([
    {
      _id: new Types.ObjectId(titleId),
      productId: product._id,
      storeId: store._id,
      userId: sellerId,
      field: "title",
      text: "A better title",
      status: "pending",
      createdAt: new Date(Date.now() - 1000),
    },
    {
      _id: new Types.ObjectId(noteId),
      productId: product._id,
      storeId: store._id,
      userId: sellerId,
      field: "specs",
      text: "The weight is 180 g, not 200 g.",
      status: "pending",
      createdAt: new Date(),
    },
  ]);
  await createUser({ email: "boss@example.com", role: "admin" });
  admin = await signIn(app, "boss@example.com");
  await createUser({ email: "buyer@example.com" });
  user = await signIn(app, "buyer@example.com");
});

describe("GET /api/v1/admin/suggestions", () => {
  it("is for admins only", async () => {
    await send({}, "/admin/suggestions").expect(401);
    await send(user, "/admin/suggestions").expect(403);
  });

  it("lists the queue with the page's text now and the counts", async () => {
    const res = await send(admin, "/admin/suggestions").expect(200);
    const rows = bodyOf(res).data;
    expect(rows.map((r) => r.field)).toEqual(["title", "specs"]);
    expect(rows[0]).toMatchObject({
      now: product.title.en,
      text: "A better title",
      store: { name: store.name },
      product: { id: product._id.toHexString() },
    });
    expect(rows[1]!.now).toBeNull();
    expect(bodyOf(res).meta.counts).toEqual({
      pending: 2,
      approved: 0,
      rejected: 0,
    });
  });
});

describe("POST /api/v1/admin/suggestions/:id/approve|reject|reopen", () => {
  it("applies an approved title, tells the seller and undoes it", async () => {
    await post(admin, `/admin/suggestions/${titleId}/approve`).expect(204);
    await settleAfterResponse();
    expect((await Product.findById(product._id).lean())!.title.en).toBe(
      "A better title",
    );
    expect(
      await Notification.exists({
        userId: sellerId,
        type: "suggestion.approved",
      }),
    ).toBeTruthy();
    const approved = bodyOf(
      await send(admin, "/admin/suggestions?status=approved").expect(200),
    ).data;
    expect(approved[0]!.now).toBe(product.title.en);
    // Twice: it isn't waiting any more.
    await post(admin, `/admin/suggestions/${titleId}/approve`).expect(409);

    await post(admin, `/admin/suggestions/${titleId}/reopen`).expect(204);
    expect((await Product.findById(product._id).lean())!.title.en).toBe(
      product.title.en,
    );
    expect((await Suggestion.findById(titleId).lean())!.status).toBe("pending");
  });

  it("approves a note without changing the product", async () => {
    await post(admin, `/admin/suggestions/${noteId}/approve`).expect(204);
    expect((await Product.findById(product._id).lean())!.title.en).toBe(
      product.title.en,
    );
  });

  it("rejects with a reason, and undoes it", async () => {
    await post(admin, `/admin/suggestions/${noteId}/reject`, {
      reason: "short",
    }).expect(422);
    await post(admin, `/admin/suggestions/${noteId}/reject`, {
      reason: "It doesn't match the spec sheet.",
    }).expect(204);
    await settleAfterResponse();
    const rows = bodyOf(
      await send(admin, "/admin/suggestions?status=rejected").expect(200),
    ).data;
    expect(rows[0]!.reason).toBe("It doesn't match the spec sheet.");
    expect(
      await Notification.exists({ type: "suggestion.rejected" }),
    ).toBeTruthy();
    await post(admin, `/admin/suggestions/${noteId}/reopen`).expect(204);
    await post(admin, `/admin/suggestions/${noteId}/reopen`).expect(409);
  });

  it("is for admins only and 404s an unknown one", async () => {
    await post(user, `/admin/suggestions/${noteId}/approve`).expect(403);
    await post(
      admin,
      `/admin/suggestions/${new Types.ObjectId().toHexString()}/approve`,
    ).expect(404);
  });
});

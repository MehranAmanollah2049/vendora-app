import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { realtime } from "../../src/lib/drivers/realtime.js";
import { Request } from "../../src/modules/requests/request.model.js";
import type { PublicRequest } from "../../src/modules/requests/request.types.js";
import { Store } from "../../src/modules/stores/store.model.js";
import { User } from "../../src/modules/users/user.model.js";
import { cookieHeader, createUser, signIn, type Jar } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";
import { APP_ORIGIN } from "../setup.js";

useTestDb();
const app = createApp();

const store = {
  storeName: "Morgan Audio!",
  description: "Headphones and speakers.",
  businessType: "individual",
  contact: { email: "shop@example.com", phone: "+14155550142" },
  address: { country: "US", city: "San Francisco", line1: "1 Market St" },
} as const;
const seller = { type: "seller", payload: store };

type Mine = {
  seller: PublicRequest | null;
  admin: PublicRequest | null;
  closeStore: PublicRequest | null;
  store: { name: string; slug: string; status: string } | null;
};
const none = { seller: null, admin: null, closeStore: null, store: null };
const dataOf = (res: request.Response) =>
  (res.body as { data: PublicRequest }).data;
const errorOf = (res: request.Response) =>
  (res.body as { error: { code: string; details: { fields: object } } }).error;

const post = (jar: Jar, path: string, body: object = {}) =>
  request(app)
    .post(`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(body);
const mine = async (jar: Jar) =>
  (
    (
      await request(app)
        .get("/api/v1/requests/me")
        .set("Cookie", cookieHeader(jar))
        .expect(200)
    ).body as { data: Mine }
  ).data;

describe("requests", () => {
  it("sends a seller request, shows it waiting, and tells the open pages", async () => {
    await createUser();
    const jar = await signIn(app);
    expect(await mine(jar)).toEqual(none);
    const publish = vi.spyOn(realtime(), "publish");
    const res = await post(jar, "/requests", seller).expect(201);
    const sent = dataOf(res);
    expect(sent).toMatchObject({
      type: "seller",
      status: "pending",
      reason: null,
      store: { ...store, storeSlug: "morgan-audio" },
    });
    expect(publish).toHaveBeenCalledWith(
      expect.stringMatching(/^private-user-/),
      "request.updated",
      { id: sent.id, status: "pending" },
    );
    publish.mockRestore();
    expect(await mine(jar)).toEqual({ ...none, seller: sent });
  });

  it("allows one waiting request of each type", async () => {
    await Request.syncIndexes();
    await createUser();
    const jar = await signIn(app);
    await post(jar, "/requests", seller).expect(201);
    const again = await post(jar, "/requests", seller).expect(409);
    expect(errorOf(again).code).toBe("CONFLICT");
    // The admin one is another type.
    const admin = await post(jar, "/requests", { type: "admin" }).expect(201);
    expect(dataOf(admin)).toMatchObject({ type: "admin", store: null });
  });

  it("makes the store link unique", async () => {
    await Store.create({
      name: "Morgan Audio",
      slug: "morgan-audio",
      contact: store.contact,
      address: store.address,
      businessType: "company",
    });
    const other = await createUser({ email: "other@example.com" });
    await Request.create({
      type: "seller",
      userId: other._id,
      payload: { ...store, storeSlug: "morgan-audio-2" },
    });
    await createUser();
    const jar = await signIn(app);
    const res = await post(jar, "/requests", seller).expect(201);
    expect(dataOf(res).store?.storeSlug).toBe("morgan-audio-3");
  });

  it("cancels only a waiting request of the caller's own", async () => {
    await createUser();
    const jar = await signIn(app);
    const { id } = dataOf(await post(jar, "/requests", seller).expect(201));
    const other = await createUser({ email: "other@example.com" });
    const theirs = await Request.create({
      type: "admin",
      userId: other._id,
    });
    await post(jar, `/requests/${theirs.id}/cancel`).expect(404);
    const res = await post(jar, `/requests/${id}/cancel`).expect(200);
    expect(dataOf(res).status).toBe("cancelled");
    await post(jar, `/requests/${id}/cancel`).expect(409);
    // Cancelled is as if never sent, so it can be sent again.
    expect((await mine(jar)).seller).toBeNull();
    await post(jar, "/requests", seller).expect(201);
  });

  it("shows the reason of a rejection, and allows asking again", async () => {
    const me = await createUser();
    await Request.create({
      type: "seller",
      userId: me._id,
      payload: { ...store, storeSlug: "morgan-audio" },
      status: "rejected",
      reason: "The name is taken.",
    });
    const jar = await signIn(app);
    expect((await mine(jar)).seller).toMatchObject({
      status: "rejected",
      reason: "The name is taken.",
    });
    await post(jar, "/requests", seller).expect(201);
  });

  it("refuses what the person already is", async () => {
    const me = await createUser({ role: "admin" });
    await User.updateOne({ _id: me._id }, { storeId: me._id });
    const jar = await signIn(app);
    await post(jar, "/requests", seller).expect(409);
    await post(jar, "/requests", { type: "admin" }).expect(409);
  });

  it("shows a seller their store and lets them ask to close it", async () => {
    await Request.syncIndexes();
    const me = await createUser();
    const jar = await signIn(app);
    await post(jar, "/requests", { type: "close_store" }).expect(409);
    const owned = await Store.create({
      name: "Morgan Audio",
      slug: "morgan-audio",
      ownerId: me._id,
      contact: store.contact,
      address: store.address,
      businessType: "individual",
    });
    await User.updateOne({ _id: me._id }, { storeId: owned._id });
    expect(await mine(jar)).toMatchObject({
      store: { name: "Morgan Audio", slug: "morgan-audio", status: "active" },
      closeStore: null,
    });
    const asked = dataOf(
      await post(jar, "/requests", { type: "close_store" }).expect(201),
    );
    expect(asked).toMatchObject({ type: "close_store", status: "pending" });
    await post(jar, "/requests", { type: "close_store" }).expect(409);
    expect((await mine(jar)).closeStore).toEqual(asked);
    await post(jar, `/requests/${asked.id}/cancel`).expect(200);
    expect((await mine(jar)).closeStore).toBeNull();
  });

  it("checks the form", async () => {
    await createUser();
    const jar = await signIn(app);
    const res = await post(jar, "/requests", {
      type: "seller",
      payload: { ...store, storeName: " ", logo: "http://x" },
    }).expect(422);
    expect(Object.keys(errorOf(res).details.fields)).toEqual(
      expect.arrayContaining(["payload.storeName"]),
    );
    await post(jar, "/requests", { type: "buyer" }).expect(422);
  });

  it("needs a session", async () => {
    await request(app).get("/api/v1/requests/me").expect(401);
  });
});

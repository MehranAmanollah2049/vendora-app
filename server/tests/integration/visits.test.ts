import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { Visit } from "../../src/modules/visits/visit.model.js";
import type { PublicVisit } from "../../src/modules/visits/visit.types.js";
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
const ids = data.products.map((p) => p._id.toHexString());

const record = (jar: Jar, body: object) =>
  request(app)
    .post("/api/v1/visits")
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token)
    .send(body);
const remove = (jar: Jar, path: string) =>
  request(app)
    .delete(`/api/v1/visits${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token);
const list = async (jar: Jar) => {
  const res = await request(app)
    .get("/api/v1/visits")
    .set("Cookie", cookieHeader(jar))
    .expect(200);
  expect(res.headers["cache-control"]).toBe("no-store");
  return (res.body as { data: PublicVisit[] }).data;
};

describe("visits", () => {
  beforeEach(async () => {
    await insertDemoData(mongoose.connection.db!, data, {
      priceHistory: false,
    });
  });

  it("lists the caller's own, the newest first; a repeat moves up", async () => {
    await createUser();
    const jar = await signIn(app);
    expect(await list(jar)).toEqual([]);
    for (const id of [ids[0], ids[1], ids[0]]) {
      await record(jar, { productId: id }).expect(204);
    }
    const visits = await list(jar);
    expect(visits.map((v) => v.id)).toEqual([ids[0], ids[1]]);
    expect(visits[0]!.title).toBe(data.products[0]!.title.en);
    expect(Date.parse(visits[0]!.visitedAt)).toBeLessThanOrEqual(Date.now());
  });

  it("keeps the newest 20", async () => {
    const { _id: userId } = await createUser();
    const jar = await signIn(app);
    await Visit.insertMany(
      data.products.slice(0, 20).map((p, i) => ({
        userId,
        productId: p._id,
        visitedAt: new Date(Date.now() - (i + 1) * 60_000),
      })),
    );
    await record(jar, { productId: ids[20] }).expect(204);
    const visits = await list(jar);
    expect(visits.map((v) => v.id)).toEqual([ids[20], ...ids.slice(0, 19)]);
    expect(await Visit.countDocuments({ userId })).toBe(20);
  });

  it("shows a product nobody sells any more as out of stock", async () => {
    await createUser();
    const jar = await signIn(app);
    await record(jar, { productId: ids[0] }).expect(204);
    await mongoose.connection.db!.collection("offers").deleteMany({});
    expect(await list(jar)).toMatchObject([{ id: ids[0], stock: 0 }]);
  });

  it("refuses guests, bad ids and products that aren't public", async () => {
    await request(app).get("/api/v1/visits").expect(401);
    await request(app)
      .post("/api/v1/visits")
      .set("Origin", APP_ORIGIN)
      .send({ productId: ids[0] })
      .expect(401);

    await createUser();
    const jar = await signIn(app);
    await record(jar, { productId: "nope" }).expect(422);
    await record(jar, { productId: ids[0], userId: ids[1] }).expect(422);
    await record(jar, { productId: "f".repeat(24) }).expect(404);
    await mongoose.connection
      .db!.collection("products")
      .updateOne(
        { _id: data.products[0]!._id },
        { $set: { status: "hidden" } },
      );
    await record(jar, { productId: ids[0] }).expect(404);
  });

  it("removes one, or clears the caller's own only", async () => {
    await createUser();
    const jar = await signIn(app);
    for (const id of [ids[0], ids[1], ids[2]]) {
      await record(jar, { productId: id }).expect(204);
    }
    await remove(jar, `/${ids[1]}`).expect(204);
    await remove(jar, `/${ids[1]}`).expect(204);
    expect((await list(jar)).map((v) => v.id)).toEqual([ids[2], ids[0]]);
    await remove(jar, "/nope").expect(422);

    const others = await Visit.countDocuments();
    await remove(jar, "").expect(204);
    expect(await list(jar)).toEqual([]);
    expect(await Visit.countDocuments()).toBe(others - 2);
    await request(app)
      .delete("/api/v1/visits")
      .set("Origin", APP_ORIGIN)
      .expect(401);
  });

  it("seeded visits validate through the model", async () => {
    for (const visit of await Visit.find()) await visit.validate();
    expect(await Visit.countDocuments()).toBe(data.visits.length);
  });
});

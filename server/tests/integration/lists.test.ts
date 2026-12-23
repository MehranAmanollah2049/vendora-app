import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { buildDemoData, insertDemoData } from "../../seed/demo.js";
import { createApp } from "../../src/app.js";
import { FavoriteList } from "../../src/modules/lists/list.model.js";
import type { PublicList } from "../../src/modules/lists/list.types.js";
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

const send = (
  jar: Jar,
  method: "post" | "put" | "patch" | "delete",
  path: string,
) =>
  request(app)
    [method](`/api/v1${path}`)
    .set("Origin", APP_ORIGIN)
    .set("Cookie", cookieHeader(jar))
    .set("X-CSRF-Token", jar.csrf_token);
const lists = async (jar: Jar) => {
  const res = await request(app)
    .get("/api/v1/lists")
    .set("Cookie", cookieHeader(jar))
    .expect(200);
  expect(res.headers["cache-control"]).toBe("no-store");
  return (res.body as { data: PublicList[] }).data;
};
const save = (jar: Jar, list: string, product: string) =>
  send(jar, "put", `/lists/${list}/items/${product}`);

describe("lists", () => {
  beforeEach(async () => {
    await insertDemoData(mongoose.connection.db!, data, {
      priceHistory: false,
    });
  });

  it("makes Favorites on the first read, once", async () => {
    const { _id: userId } = await createUser();
    const jar = await signIn(app);
    const [first] = await lists(jar);
    expect(first).toMatchObject({
      name: "Favorites",
      isDefault: true,
      productIds: [],
      previews: [],
    });
    expect(await lists(jar)).toEqual([first]);
    expect(await FavoriteList.countDocuments({ userId })).toBe(1);
  });

  it("saves and removes, idempotently, newest first", async () => {
    await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    await save(jar, fav!.id, ids[0]!).expect(204);
    await save(jar, fav!.id, ids[1]!).expect(204);
    await save(jar, fav!.id, ids[0]!).expect(204);
    expect((await lists(jar))[0]!.productIds).toEqual([ids[1], ids[0]]);

    await send(jar, "delete", `/lists/${fav!.id}/items/${ids[1]}`).expect(204);
    await send(jar, "delete", `/lists/${fav!.id}/items/${ids[1]}`).expect(204);
    expect((await lists(jar))[0]!.productIds).toEqual([ids[0]]);
  });

  it("creates lists after Favorites, at most 20 in all", async () => {
    const { _id: userId } = await createUser();
    const jar = await signIn(app);
    await lists(jar);
    const res = await send(jar, "post", "/lists")
      .send({ name: "  Gifts " })
      .expect(201);
    expect((res.body as { data: PublicList }).data).toMatchObject({
      name: "Gifts",
      isDefault: false,
      productIds: [],
    });
    expect((await lists(jar)).map((l) => l.name)).toEqual([
      "Favorites",
      "Gifts",
    ]);

    await FavoriteList.insertMany(
      Array.from({ length: 18 }, (_, i) => ({
        userId,
        name: `L${i}`,
        isDefault: false,
        items: [],
      })),
    );
    await send(jar, "post", "/lists").send({ name: "One more" }).expect(409);
  });

  it("refuses a full list but not a product already in it", async () => {
    const { _id: userId } = await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    await FavoriteList.updateOne(
      { userId, isDefault: true },
      {
        $set: {
          items: data.products.slice(0, 200).map((p) => ({
            productId: p._id,
            addedAt: new Date(),
          })),
        },
      },
    );
    await save(jar, fav!.id, ids[0]!).expect(204);
    await save(jar, fav!.id, ids[200]!).expect(409);
  });

  it("keeps lists private and refuses bad input", async () => {
    await request(app).get("/api/v1/lists").expect(401);
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    const [theirs] = await lists(other);

    await createUser();
    const jar = await signIn(app);
    await save(jar, theirs!.id, ids[0]!).expect(404);
    await send(jar, "delete", `/lists/${theirs!.id}/items/${ids[0]}`).expect(
      404,
    );
    const [fav] = await lists(jar);
    await save(jar, fav!.id, "nope").expect(422);
    await save(jar, fav!.id, "f".repeat(24)).expect(404);
    await send(jar, "post", "/lists").send({ name: "" }).expect(422);
    await send(jar, "post", "/lists")
      .send({ name: "a".repeat(41) })
      .expect(422);
    await send(jar, "post", "/lists")
      .send({ name: "x", isDefault: true })
      .expect(422);
    await mongoose.connection
      .db!.collection("products")
      .updateOne(
        { _id: data.products[0]!._id },
        { $set: { status: "hidden" } },
      );
    await save(jar, fav!.id, ids[0]!).expect(404);
  });

  it("shows the newest products' photos, only those on sale", async () => {
    await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    for (const id of ids.slice(0, 6)) await save(jar, fav!.id, id).expect(204);
    await mongoose.connection
      .db!.collection("products")
      .updateOne(
        { _id: data.products[5]!._id },
        { $set: { status: "hidden" } },
      );
    const [after] = await lists(jar);
    expect(after!.productIds).toHaveLength(6);
    expect(after!.previews).toEqual(
      [4, 3, 2, 1].map((i) => data.products[i]!.images[0]!.url),
    );
  });

  it("renames and deletes own lists, never Favorites", async () => {
    await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    const res = await send(jar, "post", "/lists")
      .send({ name: "Gifts" })
      .expect(201);
    const gifts = (res.body as { data: PublicList }).data;
    await save(jar, gifts.id, ids[0]!).expect(204);

    await send(jar, "patch", `/lists/${gifts.id}`)
      .send({ name: " Presents " })
      .expect(200, { data: { id: gifts.id, name: "Presents" } });
    await send(jar, "patch", `/lists/${gifts.id}`)
      .send({ name: "" })
      .expect(422);
    await send(jar, "patch", `/lists/${fav!.id}`)
      .send({ name: "Mine" })
      .expect(409);
    await send(jar, "delete", `/lists/${fav!.id}`).expect(409);

    await send(jar, "delete", `/lists/${gifts.id}`).expect(204);
    expect((await lists(jar)).map((l) => l.name)).toEqual(["Favorites"]);
    await send(jar, "delete", `/lists/${gifts.id}`).expect(404);
  });

  it("refuses to change another person's list", async () => {
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    const res = await send(other, "post", "/lists")
      .send({ name: "Theirs" })
      .expect(201);
    const theirs = (res.body as { data: PublicList }).data;

    await createUser();
    const jar = await signIn(app);
    await send(jar, "patch", `/lists/${theirs.id}`)
      .send({ name: "Mine" })
      .expect(404);
    await send(jar, "delete", `/lists/${theirs.id}`).expect(404);
  });

  it("lists a list's products as cards, newest first", async () => {
    await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    for (const id of ids.slice(0, 3)) await save(jar, fav!.id, id).expect(204);
    await mongoose.connection
      .db!.collection("products")
      .updateOne(
        { _id: data.products[1]!._id },
        { $set: { status: "hidden" } },
      );
    const res = await request(app)
      .get(`/api/v1/lists/${fav!.id}/items`)
      .set("Cookie", cookieHeader(jar))
      .expect(200);
    const cards = (res.body as { data: { id: string; title: string }[] }).data;
    expect(cards.map((c) => c.id)).toEqual([ids[2], ids[0]]);
    expect(cards[0]!.title).toEqual(expect.any(String));
  });

  it("moves a product to the front of another list", async () => {
    await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    const res = await send(jar, "post", "/lists")
      .send({ name: "Gifts" })
      .expect(201);
    const gifts = (res.body as { data: PublicList }).data;
    await save(jar, gifts.id, ids[1]!).expect(204);
    await save(jar, fav!.id, ids[0]!).expect(204);

    const move = (from: string, product: string, toListId: string) =>
      send(jar, "post", `/lists/${from}/items/${product}/move`).send({
        toListId,
      });
    await move(fav!.id, ids[0]!, gifts.id).expect(204);
    const [f, g] = await lists(jar);
    expect(f!.productIds).toEqual([]);
    expect(g!.productIds).toEqual([ids[0], ids[1]]);

    // Not in that list, or into a list that isn't yours.
    await move(fav!.id, ids[0]!, gifts.id).expect(404);
    await move(gifts.id, ids[0]!, "f".repeat(24)).expect(404);
    await move(gifts.id, ids[0]!, "nope").expect(422);
    expect((await lists(jar))[1]!.productIds).toEqual([ids[0], ids[1]]);
  });

  it("keeps another person's list items private", async () => {
    await createUser({ email: "other@example.com" });
    const other = await signIn(app, "other@example.com");
    const [theirs] = await lists(other);
    await save(other, theirs!.id, ids[0]!).expect(204);

    await createUser();
    const jar = await signIn(app);
    const [fav] = await lists(jar);
    await request(app)
      .get(`/api/v1/lists/${theirs!.id}/items`)
      .set("Cookie", cookieHeader(jar))
      .expect(404);
    await send(jar, "post", `/lists/${theirs!.id}/items/${ids[0]}/move`)
      .send({ toListId: fav!.id })
      .expect(404);
  });

  it("seeded lists validate through the model", async () => {
    for (const list of await FavoriteList.find()) await list.validate();
    expect(await FavoriteList.countDocuments()).toBe(data.favoriteLists.length);
  });
});
